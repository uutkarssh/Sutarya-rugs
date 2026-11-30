import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  canTransition,
  ORDER_STATUSES,
  shouldRestoreStock,
} from "@/lib/orders-status";
import {
  computeCheckoutSignatureForTest,
  computeWebhookSignatureForTest,
} from "@/lib/razorpay";

describe("K.9 order status transitions", () => {
  it("allows the happy path", () => {
    expect(canTransition("PENDING_PAYMENT", "CONFIRMED")).toBe(true);
    expect(canTransition("CONFIRMED", "PROCESSING")).toBe(true);
    expect(canTransition("PROCESSING", "SHIPPED")).toBe(true);
    expect(canTransition("SHIPPED", "DELIVERED")).toBe(true);
  });

  it("blocks backwards transitions (spec Section J)", () => {
    expect(canTransition("DELIVERED", "PROCESSING")).toBe(false);
    expect(canTransition("SHIPPED", "CONFIRMED")).toBe(false);
    expect(canTransition("DELIVERED", "CONFIRMED")).toBe(false);
    expect(canTransition("PENDING_PAYMENT", "SHIPPED")).toBe(false);
  });

  it("allows cancellation only before shipping", () => {
    expect(canTransition("PENDING_PAYMENT", "CANCELLED")).toBe(true);
    expect(canTransition("CONFIRMED", "CANCELLED")).toBe(true);
    expect(canTransition("PROCESSING", "CANCELLED")).toBe(true);
    expect(canTransition("SHIPPED", "CANCELLED")).toBe(false);
    expect(canTransition("DELIVERED", "CANCELLED")).toBe(false);
  });

  it("terminal states have no outgoing transitions", () => {
    expect(canTransition("CANCELLED", "CONFIRMED")).toBe(false);
    expect(canTransition("RETURNED", "DELIVERED")).toBe(false);
  });

  it("supports the return flow", () => {
    expect(canTransition("DELIVERED", "RETURN_REQUESTED")).toBe(true);
    expect(canTransition("RETURN_REQUESTED", "RETURNED")).toBe(true);
    expect(canTransition("RETURN_REQUESTED", "DELIVERED")).toBe(true); // rejected return
  });

  it("stock restores only for un-fulfilled orders", () => {
    expect(shouldRestoreStock("PENDING_PAYMENT")).toBe(true);
    expect(shouldRestoreStock("CONFIRMED")).toBe(true);
    expect(shouldRestoreStock("PROCESSING")).toBe(true);
    expect(shouldRestoreStock("SHIPPED")).toBe(false);
    expect(shouldRestoreStock("DELIVERED")).toBe(false);
  });

  it("exposes exactly the eight spec statuses", () => {
    expect(ORDER_STATUSES).toHaveLength(8);
  });
});

describe("K.9 Razorpay signature verification (real HMAC)", () => {
  const KEY_SECRET = "test-key-secret-9f8a7b6c";
  const WEBHOOK_SECRET = "test-webhook-secret-4d3e2f1a";

  const originalEnv = {
    keyId: process.env.RAZORPAY_KEY_ID,
    keySecret: process.env.RAZORPAY_KEY_SECRET,
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
  };

  beforeAll(() => {
    process.env.RAZORPAY_KEY_ID = "rzp_test_fake";
    process.env.RAZORPAY_KEY_SECRET = KEY_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
  });

  afterAll(() => {
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  it("accepts a correctly-signed checkout payload", async () => {
    const { verifyCheckoutSignature } = await import("@/lib/razorpay");
    const orderId = "order_test123";
    const paymentId = "pay_test456";
    const signature = computeCheckoutSignatureForTest({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      keySecret: KEY_SECRET,
    });
    expect(verifyCheckoutSignature({ razorpayOrderId: orderId, razorpayPaymentId: paymentId, signature })).toBe(true);
  });

  it("rejects a tampered checkout payload", async () => {
    const { verifyCheckoutSignature } = await import("@/lib/razorpay");
    const signature = computeCheckoutSignatureForTest({
      razorpayOrderId: "order_test123",
      razorpayPaymentId: "pay_legit",
      keySecret: KEY_SECRET,
    });
    // Attacker swapped the payment id but kept the old signature.
    expect(
      verifyCheckoutSignature({ razorpayOrderId: "order_test123", razorpayPaymentId: "pay_attacker", signature }),
    ).toBe(false);
  });

  it("rejects a signature made with the wrong secret", async () => {
    const { verifyCheckoutSignature } = await import("@/lib/razorpay");
    const signature = computeCheckoutSignatureForTest({
      razorpayOrderId: "order_test123",
      razorpayPaymentId: "pay_test456",
      keySecret: "wrong-secret",
    });
    expect(verifyCheckoutSignature({ razorpayOrderId: "order_test123", razorpayPaymentId: "pay_test456", signature })).toBe(false);
  });

  it("verifies webhook signatures over the RAW body", async () => {
    const { verifyWebhookSignature } = await import("@/lib/razorpay");
    const rawBody = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_X", order_id: "order_Y" } } },
    });
    const good = computeWebhookSignatureForTest(rawBody, WEBHOOK_SECRET);
    expect(verifyWebhookSignature(rawBody, good)).toBe(true);
    expect(verifyWebhookSignature(rawBody + " ", good)).toBe(false); // body tampered
    expect(verifyWebhookSignature(rawBody, "f".repeat(64))).toBe(false); // fake signature
  });

  it("rejects using the key secret as the webhook secret", async () => {
    const { verifyWebhookSignature } = await import("@/lib/razorpay");
    const rawBody = '{"event":"payment.captured"}';
    const wrongSecretSignature = computeWebhookSignatureForTest(rawBody, KEY_SECRET);
    expect(verifyWebhookSignature(rawBody, wrongSecretSignature)).toBe(false);
  });
});
