import { NextResponse, type NextRequest } from "next/server";
import { Query } from "node-appwrite";

import { findRow, getRow, runTransaction, T } from "@/lib/appwrite/tables";
import { mapOrder, mapPayment, jsonText } from "@/lib/appwrite/models";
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
  const paymentRow = await findRow(T.payments, [Query.equal("razorpayOrderId", razorpayOrderId)]);
  if (!paymentRow) {
    return NextResponse.json({ error: "No matching order found for this payment." }, { status: 404 });
  }
  const payment = mapPayment(paymentRow);
  const orderRow = await getRow(T.orders, payment.orderId);
  if (!orderRow) {
    return NextResponse.json({ error: "No matching order found for this payment." }, { status: 404 });
  }
  const order = mapOrder(orderRow);
  if (order.orderNumber !== orderNumber) {
    return NextResponse.json({ error: "No matching order found for this payment." }, { status: 404 });
  }

  // IDEMPOTENCY: already processed?
  const existing = await findRow(T.payments, [Query.equal("razorpayPaymentId", razorpayPaymentId)]);
  if (existing && existing.$id !== payment.id) {
    console.error(`[verify] payment id ${razorpayPaymentId} already used by payment ${existing.$id}`);
  }
  if (order.paymentStatus === "PAID") {
    return NextResponse.json({ ok: true, orderNumber, alreadyVerified: true });
  }
  if (payment.razorpayPaymentId && payment.razorpayPaymentId !== razorpayPaymentId) {
    return NextResponse.json({ error: "This order is already settled with a different payment." }, { status: 409 });
  }

  await runTransaction(async (tx) => {
    await tx.update(T.payments, payment.id, {
      razorpayPaymentId,
      signature,
      status: "CAPTURED",
      rawPayload: jsonText({ source: "checkout_verify", razorpayOrderId, razorpayPaymentId }),
    });
    if (order.status === "PENDING_PAYMENT") {
      await tx.update(T.orders, order.id, { paymentStatus: "PAID", status: "CONFIRMED" });
      await tx.create(T.orderEvents, crypto.randomUUID().replace(/-/g, ""), {
        orderId: order.id,
        status: "CONFIRMED",
        note: "Payment verified (Razorpay checkout)",
        createdByAdminId: null,
      });
    }
  });

  return NextResponse.json({ ok: true, orderNumber, alreadyVerified: false });
}
