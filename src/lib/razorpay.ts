import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { requireRazorpayCredentials, requireRazorpayWebhookSecret } from "@/lib/env";

/**
 * Razorpay integration via REST (no SDK — keeps the serverless bundle
 * small). Signature verification uses node:crypto HMAC-SHA256, exactly as
 * documented by Razorpay:
 *   checkout: HMAC_SHA256(`${razorpay_order_id}|${razorpay_payment_id}`, key_secret)
 *   webhook:  HMAC_SHA256(raw_request_body, webhook_secret)
 */

export type RazorpayOrder = {
  id: string;
  amount: number; // paise
  currency: string;
  receipt: string | null;
  status: string;
};

/** Creates a Razorpay order (amount in PAISE). Throws with a clear message. */
export async function createRazorpayOrder(params: {
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrder> {
  if (!Number.isInteger(params.amountPaise) || params.amountPaise < 100) {
    throw new Error("Razorpay order amount must be integer paise of at least ₹1.");
  }
  const { keyId, keySecret } = requireRazorpayCredentials();

  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: "INR",
      receipt: params.receipt,
      notes: params.notes ?? {},
    }),
  });

  if (!response.ok) {
    // Never log the key; only the status and error code.
    const body = (await response.json().catch(() => ({}))) as { error?: { code?: string } };
    throw new Error(`Razorpay order creation failed (${response.status}${body.error ? `: ${body.error.code}` : ""}).`);
  }
  return (await response.json()) as RazorpayOrder;
}

function hmacEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/** Verifies the client-side Checkout success signature (spec Section K.2). */
export function verifyCheckoutSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  signature: string;
}): boolean {
  const { keySecret } = requireRazorpayCredentials();
  const expected = createHmac("sha256", keySecret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest("hex");
  return hmacEqual(expected, params.signature);
}

/** Verifies the webhook signature over the RAW request body. */
export function verifyWebhookSignature(rawBody: string, signature: string): boolean {
  const secret = requireRazorpayWebhookSecret();
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return hmacEqual(expected, signature);
}

/** Test seam: computes a valid checkout signature (used by unit tests only). */
export function computeCheckoutSignatureForTest(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  keySecret: string;
}): string {
  return createHmac("sha256", params.keySecret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest("hex");
}

/** Test seam: computes a valid webhook signature (used by unit tests only). */
export function computeWebhookSignatureForTest(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}
