import { NextResponse, type NextRequest } from "next/server";

import { db } from "@/lib/db";
import { verifyPaymentSchema } from "@/lib/validation/checkout";
import { verifyCheckoutSignature } from "@/lib/razorpay";

/**
 * POST /api/checkout/verify — verifies the Razorpay Checkout success
 * signature SERVER-SIDE (spec Section K.2) before anything is marked paid.
 * Idempotent: verifying the same payment twice is a no-op (spec Section K.4).
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = verifyPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid verification payload." }, { status: 400 });
  }
  const { orderNumber, razorpayOrderId, razorpayPaymentId, signature } = parsed.data;

  // Signature check first — never trust client claims.
  let signatureValid: boolean;
  try {
    signatureValid = verifyCheckoutSignature({ razorpayOrderId, razorpayPaymentId, signature });
  } catch {
    return NextResponse.json({ error: "Online payments are not configured on this deployment." }, { status: 503 });
  }
  if (!signatureValid) {
    console.error(`[verify] INVALID signature for order ${orderNumber} (payment ${razorpayPaymentId})`);
    return NextResponse.json({ error: "Payment verification failed. If you were charged, contact support — your order is safe." }, { status: 400 });
  }

  // Find the local order + payment record for this Razorpay order id.
  const payment = await db.payment.findFirst({
    where: { razorpayOrderId, order: { orderNumber } },
    include: { order: true },
  });
  if (!payment) {
    return NextResponse.json({ error: "No matching order found for this payment." }, { status: 404 });
  }
  const order = payment.order;

  // IDEMPOTENCY: already processed?
  const existing = await db.payment.findFirst({ where: { razorpayPaymentId } });
  if (existing && existing.id !== payment.id) {
    console.error(`[verify] payment id ${razorpayPaymentId} already used by payment ${existing.id}`);
  }
  if (order.paymentStatus === "PAID") {
    return NextResponse.json({ ok: true, orderNumber, alreadyVerified: true });
  }
  if (payment.razorpayPaymentId && payment.razorpayPaymentId !== razorpayPaymentId) {
    return NextResponse.json({ error: "This order is already settled with a different payment." }, { status: 409 });
  }

  await db.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        razorpayPaymentId,
        signature,
        status: "CAPTURED",
        rawPayload: { source: "checkout_verify", razorpayOrderId, razorpayPaymentId },
      },
    });
    if (order.status === "PENDING_PAYMENT") {
      await tx.order.update({
        where: { id: order.id },
        data: { paymentStatus: "PAID", status: "CONFIRMED" },
      });
      await tx.orderEvent.create({
        data: { orderId: order.id, status: "CONFIRMED", note: "Payment verified (Razorpay checkout)" },
      });
    }
  });

  return NextResponse.json({ ok: true, orderNumber, alreadyVerified: false });
}
