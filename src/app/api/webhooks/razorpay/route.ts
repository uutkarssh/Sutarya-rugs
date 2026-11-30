import { NextResponse, type NextRequest } from "next/server";
import { Query } from "node-appwrite";

import { findRow, getRow, runTransaction, T } from "@/lib/appwrite/tables";
import { mapOrder, mapPayment, jsonText } from "@/lib/appwrite/models";
import { verifyWebhookSignature } from "@/lib/razorpay";

/**
 * POST /api/webhooks/razorpay — payment.captured / payment.failed events.
 *
 * Spec Section K.2/K.4: the webhook makes sure a closed browser tab never
 * loses a paid order, and processing is idempotent.
 *
 * Signature: HMAC-SHA256 of the RAW request body with RAZORPAY_WEBHOOK_SECRET
 * (different from the key secret) in the x-razorpay-signature header.
 */

type RazorpayWebhook = {
  event: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        status?: string;
        method?: string;
        error_description?: string;
      };
    };
  };
};

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature") ?? "";

  let valid: boolean;
  try {
    valid = verifyWebhookSignature(rawBody, signature);
  } catch {
    return NextResponse.json({ error: "Webhook secret not configured." }, { status: 503 });
  }
  if (!valid) {
    console.error("[razorpay-webhook] invalid signature");
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  let event: RazorpayWebhook;
  try {
    event = JSON.parse(rawBody) as RazorpayWebhook;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const payment = event.payload?.payment?.entity;
  if (!payment?.id || !payment.order_id) {
    // Not a payment event we act on (refund details, disputes, etc. are
    // handled manually by the owner).
    return NextResponse.json({ ok: true, ignored: event.event });
  }

  const localPaymentRow = await findRow(T.payments, [Query.equal("razorpayOrderId", payment.order_id)]);
  if (!localPaymentRow) {
    // Unknown order — log for investigation, but acknowledge so Razorpay
    // doesn't retry forever.
    console.error(`[razorpay-webhook] no local payment for razorpay order ${payment.order_id}`);
    return NextResponse.json({ ok: true, ignored: "unknown_order" });
  }
  const localPayment = mapPayment(localPaymentRow);
  const orderRow = await getRow(T.orders, localPayment.orderId);
  if (!orderRow) {
    return NextResponse.json({ ok: true, ignored: "unknown_order" });
  }
  const order = mapOrder(orderRow);

  switch (event.event) {
    case "payment.captured":
    case "payment.authorized": {
      // IDEMPOTENT: skip if this payment was already processed.
      if (order.paymentStatus === "PAID") {
        return NextResponse.json({ ok: true, idempotent: true });
      }

      await runTransaction(async (tx) => {
        await tx.update(T.payments, localPayment.id, {
          razorpayPaymentId: payment.id,
          status: "CAPTURED",
          rawPayload: jsonText({ source: "webhook", event: event.event, method: payment.method ?? null }),
        });
        if (order.status === "PENDING_PAYMENT") {
          await tx.update(T.orders, order.id, { paymentStatus: "PAID", status: "CONFIRMED" });
          await tx.create(T.orderEvents, crypto.randomUUID().replace(/-/g, ""), {
            orderId: order.id,
            status: "CONFIRMED",
            note: "Payment verified (Razorpay webhook)",
            createdByAdminId: null,
          });
        }
      });
      return NextResponse.json({ ok: true });
    }

    case "payment.failed": {
      if (order.paymentStatus === "PAID") {
        return NextResponse.json({ ok: true, idempotent: true });
      }
      await runTransaction(async (tx) => {
        await tx.update(T.payments, localPayment.id, {
          status: "FAILED",
          rawPayload: jsonText({ source: "webhook", event: "payment.failed", error: payment.error_description ?? null }),
        });
        await tx.update(T.orders, order.id, { paymentStatus: "FAILED" });
      });
      return NextResponse.json({ ok: true });
    }

    default:
      return NextResponse.json({ ok: true, ignored: event.event });
  }
}
