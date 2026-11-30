import "server-only";

import { Query } from "node-appwrite";

import { findRow, getRow, listRows, runTransaction, updateRow, T } from "@/lib/appwrite/tables";
import { jsonText, mapOrder, mapPayment, type Order, type Payment } from "@/lib/appwrite/models";
import { amountMatchesPaise, verifyFamPayment } from "@/lib/famgateway";

/**
 * Shared, idempotent payment confirmation for FamGateway UPI orders.
 *
 * Three entry points converge here (spec Section K.4 — a closed browser tab
 * never loses a paid order, and processing is idempotent):
 *   • POST /api/webhooks/famgateway  (signature-verified push)
 *   • GET  /api/checkout/return      (hosted-checkout redirect)
 *   • POST /api/checkout/verify      (our own UI polling → server check)
 *
 * NOTHING is marked paid on the client's say-so: every path asks the
 * FamGateway verify-order endpoint (server-to-server, API key) or verifies
 * the HMAC webhook signature, and the settled amount must equal the order
 * total computed by OUR server at checkout.
 */

export type ConfirmOutcome =
  | { ok: true; orderNumber: string; alreadyPaid: boolean }
  | { ok: false; status: "pending" | "expired" | "amount_mismatch" | "not_found" | "gateway_error"; message: string };

/** Finds the local payment row for a FamGateway order id. */
export async function findPaymentByFamOrderId(famOrderId: string): Promise<{ payment: Payment; order: Order } | null> {
  const paymentRow = await findRow(T.payments, [Query.equal("famOrderId", famOrderId)]);
  if (!paymentRow) return null;
  const payment = mapPayment(paymentRow);
  const orderRow = await getRow(T.orders, payment.orderId);
  if (!orderRow) return null;
  return { payment, order: mapOrder(orderRow) };
}

/**
 * Authoritative confirmation: asks FamGateway, checks the amount, then marks
 * the payment CAPTURED and the order PAID/CONFIRMED — exactly once.
 */
export async function confirmFamPayment(params: {
  famOrderId: string;
  source: "webhook" | "return" | "verify";
  /** Pre-verified webhook payload (skips the verify-order round-trip). */
  webhook?: { utr?: string | null; senderName?: string | null; amount?: string | number | null };
}): Promise<ConfirmOutcome> {
  const found = await findPaymentByFamOrderId(params.famOrderId);
  if (!found) return { ok: false, status: "not_found", message: "No matching order for this payment." };
  const { payment, order } = found;

  // IDEMPOTENCY: already processed.
  if (order.paymentStatus === "PAID") {
    return { ok: true, orderNumber: order.orderNumber, alreadyPaid: true };
  }
  if (order.status === "CANCELLED") {
    return { ok: false, status: "not_found", message: "This order was cancelled." };
  }

  let utr: string | null = null;
  let senderName: string | null = null;
  let amount: string | number | null = null;

  if (params.webhook) {
    // Signature already verified by the caller; trust the payload.
    utr = params.webhook.utr ?? null;
    senderName = params.webhook.senderName ?? null;
    amount = params.webhook.amount ?? null;
    if (order.status !== "PENDING_PAYMENT") {
      // Paid through another path already handled above; nothing to do.
      return { ok: true, orderNumber: order.orderNumber, alreadyPaid: true };
    }
  } else {
    // Ask the gateway (authoritative, server-to-server).
    let verification;
    try {
      verification = await verifyFamPayment(params.famOrderId);
    } catch (e) {
      return {
        ok: false,
        status: "gateway_error",
        message: e instanceof Error ? e.message : "FamGateway verification failed.",
      };
    }
    if (verification.status !== "success") {
      return {
        ok: false,
        status: verification.status,
        message: verification.status === "expired" ? "This payment session expired." : "Payment is still pending.",
      };
    }
    utr = verification.utr;
    senderName = verification.senderName;
    amount = verification.amount;
  }

  // AMOUNT CHECK: the settled amount must equal our server-computed total.
  if (!amountMatchesPaise(amount, order.totalPaise)) {
    console.error(
      `[payments] AMOUNT MISMATCH for ${order.orderNumber} (fam ${params.famOrderId}): ` +
        `gateway=${String(amount)} expected=${order.totalPaise}p — NOT marked paid`,
    );
    return {
      ok: false,
      status: "amount_mismatch",
      message: "The paid amount does not match the order total. Our team will contact you.",
    };
  }

  await runTransaction(async (tx) => {
    await tx.update(T.payments, payment.id, {
      utr,
      senderName,
      status: "CAPTURED",
      rawPayload: jsonText({ source: params.source, famOrderId: params.famOrderId, utr, senderName }),
    });
    if (order.status === "PENDING_PAYMENT") {
      await tx.update(T.orders, order.id, { paymentStatus: "PAID", status: "CONFIRMED" });
      await tx.create(T.orderEvents, crypto.randomUUID().replace(/-/g, ""), {
        orderId: order.id,
        status: "CONFIRMED",
        note: `UPI payment verified (UTR ${utr ?? "n/a"})`,
        createdByAdminId: null,
      });
    }
  });

  return { ok: true, orderNumber: order.orderNumber, alreadyPaid: false };
}

/** Marks every still-open payment row of an order as EXPIRED (retry path). */
export async function expireOpenPayments(orderId: string): Promise<void> {
  const open = await listRows(T.payments, [Query.equal("orderId", orderId), Query.equal("status", "CREATED")]);
  await Promise.all(open.map((r) => updateRow(T.payments, r.$id, { status: "EXPIRED" }).catch(() => {})));
}
