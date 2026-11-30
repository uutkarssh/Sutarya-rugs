import { NextResponse, type NextRequest } from "next/server";

import { confirmFamPayment } from "@/lib/payments";
import { verifyFamWebhookSignature } from "@/lib/famgateway";

/**
 * POST /api/webhooks/famgateway — payment.success push notifications.
 *
 * Spec Section K.2/K.4: the webhook makes sure a closed browser tab never
 * loses a paid order, and processing is idempotent.
 *
 * Signature: HMAC-SHA256 of the RAW request body with FAMGATEWAY_API_KEY as
 * the secret (FamGateway signs with the merchant API key — docs Section 6)
 * in the X-FamGateway-Signature header.
 */
type FamGatewayWebhook = {
  event?: string;
  status?: string;
  order_id?: string;
  transaction_id?: string;
  amount?: string | number;
  utr?: string;
  sender_name?: string;
  payment_time_ist?: string;
};

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-famgateway-signature") ?? "";

  let valid: boolean;
  try {
    valid = verifyFamWebhookSignature(rawBody, signature);
  } catch {
    return NextResponse.json({ error: "Payment gateway is not configured." }, { status: 503 });
  }
  if (!valid) {
    console.error("[famgateway-webhook] invalid signature");
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  let payload: FamGatewayWebhook;
  try {
    payload = JSON.parse(rawBody) as FamGatewayWebhook;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  if (!payload.order_id) {
    return NextResponse.json({ ok: true, ignored: payload.event ?? "unknown" });
  }

  // Only success events confirm payment; anything else is acknowledged so
  // the gateway's retry queue is not kept busy.
  if (payload.event !== "payment.success" && payload.status !== "success") {
    return NextResponse.json({ ok: true, ignored: payload.event ?? payload.status ?? "unknown" });
  }

  const outcome = await confirmFamPayment({
    famOrderId: payload.order_id,
    source: "webhook",
    webhook: {
      utr: payload.utr ?? null,
      senderName: payload.sender_name ?? null,
      amount: payload.amount ?? null,
    },
  });

  if (!outcome.ok && outcome.status === "not_found") {
    // Unknown payment — log for investigation, but acknowledge so the
    // gateway doesn't retry forever.
    console.error(`[famgateway-webhook] no local payment for fam order ${payload.order_id}`);
    return NextResponse.json({ ok: true, ignored: "unknown_order" });
  }
  if (!outcome.ok) {
    // amount_mismatch / gateway_error are logged inside confirmFamPayment.
    console.error(`[famgateway-webhook] order ${payload.order_id} not confirmed: ${outcome.status}`);
  }
  return NextResponse.json({ ok: true });
}
