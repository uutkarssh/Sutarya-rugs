import "server-only";

import { Query } from "node-appwrite";

import { findRow, getRow, listRows, runTransaction, updateRow, T } from "@/lib/appwrite/tables";
import { jsonText, mapOrder, mapPayment, type Order, type Payment } from "@/lib/appwrite/models";
import { amountMatchesPaise, verifyFamPayment } from "@/lib/famgateway";
import { decidePaymentConfirmation } from "@/lib/payment-logic";
import { notifyAdminOfOrder, notifyOrder } from "@/lib/email";
import { formatPaise } from "@/lib/money";

/**
 * Shared, idempotent payment confirmation for FamGateway UPI orders
 * (Fix request 2, Sections 2–3).
 *
 * Three entry points converge here (spec Section K.4 — a closed browser tab
 * never loses a paid order, and processing is idempotent):
 *   • POST /api/webhooks/famgateway  (HMAC-signature-verified push)
 *   • GET  /api/checkout/return      (hosted-checkout redirect)
 *   • POST /api/checkout/verify      (our own UI polling → server check)
 *
 * NOTHING is marked paid on the client's say-so: every path asks the
 * FamGateway verify-order endpoint (server-to-server, API key) or verifies
 * the HMAC webhook signature, and the settled amount must equal the amount
 * OUR server requested for that session (full total for UPI, the advance for
 * COD).
 *
 * On verified payment the order becomes CONFIRMED — the ONLY moment it turns
 * into a real order: owner notifications fire here (never at checkout
 * creation), and COD orders become PARTIALLY_PAID with advance/balance
 * stored.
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

/** Fire-and-forget notifications — the single email swap point. */
function fireNotifications(order: Order, verifiedAmountPaise: number, itemCount: number): void {
  const notification = {
    orderNumber: order.orderNumber,
    email: order.email,
    totalPaise: order.totalPaise,
    itemCount,
    paymentMethod: order.paymentMethod,
    status: "CONFIRMED",
    paidNowPaise: verifiedAmountPaise,
    balanceDuePaise: order.paymentMethod === "COD" ? order.totalPaise - verifiedAmountPaise : 0,
  };
  void notifyOrder(notification).catch(() => {});
  if (process.env.ADMIN_EMAIL) {
    void notifyAdminOfOrder(notification, process.env.ADMIN_EMAIL).catch(() => {});
  }
}

/**
 * Authoritative confirmation: asks FamGateway (or trusts the pre-verified
 * webhook), checks the amount against the session's requested amount, then
 * marks the payment CAPTURED and the order CONFIRMED — exactly once.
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

  let utr: string | null = null;
  let senderName: string | null = null;
  let amount: string | number | null = null;

  if (params.webhook) {
    // Signature already verified by the caller; trust the payload.
    utr = params.webhook.utr ?? null;
    senderName = params.webhook.senderName ?? null;
    amount = params.webhook.amount ?? null;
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

  // AMOUNT CHECK: the settled amount must equal what this session requested
  // (full total for UPI, the advance for COD) — both computed by OUR server.
  if (!amountMatchesPaise(amount, payment.amountPaise)) {
    console.error(
      `[payments] AMOUNT MISMATCH for ${order.orderNumber} (fam ${params.famOrderId}): ` +
        `gateway=${String(amount)} requested=${payment.amountPaise}p — NOT marked paid`,
    );
    return {
      ok: false,
      status: "amount_mismatch",
      message: "The paid amount does not match the order total. Our team will contact you.",
    };
  }

  // Pure decision core (idempotency, cancellation, COD vs UPI split).
  const decision = decidePaymentConfirmation({
    orderStatus: order.status,
    orderPaymentStatus: order.paymentStatus,
    paymentAmountPaise: payment.amountPaise,
    settledPaise: payment.amountPaise, // amountMatchesPaise guaranteed equality
    paymentMethod: order.paymentMethod,
  });

  if (decision.action === "already_paid") {
    return { ok: true, orderNumber: order.orderNumber, alreadyPaid: true };
  }
  if (decision.action === "reject_cancelled") {
    return { ok: false, status: "not_found", message: "This order was cancelled." };
  }
  if (decision.action === "not_pending") {
    // Legacy COD order that is CONFIRMED without online payment — nothing to do.
    return { ok: true, orderNumber: order.orderNumber, alreadyPaid: true };
  }
  if (decision.action === "amount_mismatch") {
    return { ok: false, status: "amount_mismatch", message: "The paid amount does not match the order total." };
  }

  const isAdvance = decision.action === "confirm_advance";
  const nextPaymentStatus = isAdvance ? "PARTIALLY_PAID" : "PAID";

  const itemRows = await listRows(T.orderItems, [Query.equal("orderId", order.id)]);
  const itemCount = itemRows.reduce((sum, r) => sum + ((r.quantity as number) ?? 0), 0);

  await runTransaction(async (tx) => {
    await tx.update(T.payments, payment.id, {
      utr,
      senderName,
      status: "CAPTURED",
      rawPayload: jsonText({ source: params.source, famOrderId: params.famOrderId, utr, senderName }),
    });
    if (order.status === "PENDING_PAYMENT") {
      await tx.update(T.orders, order.id, {
        paymentStatus: nextPaymentStatus,
        status: "CONFIRMED",
        // For COD the advance/balance were computed at checkout and stored;
        // they are re-asserted here so the row always matches the payment.
        ...(isAdvance
          ? { advancePaise: payment.amountPaise, balanceDuePaise: Math.max(0, order.totalPaise - payment.amountPaise) }
          : {}),
      });
      await tx.create(T.orderEvents, crypto.randomUUID().replace(/-/g, ""), {
        orderId: order.id,
        status: "CONFIRMED",
        note: isAdvance
          ? `COD advance ${formatPaise(payment.amountPaise)} verified (UTR ${utr ?? "n/a"}); balance ${formatPaise(order.totalPaise - payment.amountPaise)} on delivery`
          : `UPI payment verified (UTR ${utr ?? "n/a"})`,
        createdByAdminId: null,
      });
    }
  });

  // The ONLY place owner/customer emails fire (Section 2: orders reach the
  // owner only after verified payment).
  fireNotifications({ ...order, paymentStatus: nextPaymentStatus, status: "CONFIRMED" }, payment.amountPaise, itemCount);

  return { ok: true, orderNumber: order.orderNumber, alreadyPaid: false };
}

/** Marks every still-open payment row of an order as EXPIRED (retry path). */
export async function expireOpenPayments(orderId: string): Promise<void> {
  const open = await listRows(T.payments, [Query.equal("orderId", orderId), Query.equal("status", "CREATED")]);
  await Promise.all(open.map((r) => updateRow(T.payments, r.$id, { status: "EXPIRED" }).catch(() => {})));
}
