import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  canTransition,
  ORDER_STATUSES,
  shouldRestoreStock,
} from "@/lib/orders-status";
import { amountMatchesPaise, computeWebhookSignatureForTest } from "@/lib/famgateway";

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

describe("K.9 FamGateway verification (real HMAC math)", () => {
  // FamGateway signs webhooks with the merchant API key itself.
  const API_KEY = "fam_test_key_9f8a7b6c5d4e3f2a";

  const originalEnv = process.env.FAMGATEWAY_API_KEY;

  beforeAll(() => {
    process.env.FAMGATEWAY_API_KEY = API_KEY;
  });

  afterAll(() => {
    if (originalEnv === undefined) {
      delete process.env.FAMGATEWAY_API_KEY;
    } else {
      process.env.FAMGATEWAY_API_KEY = originalEnv;
    }
  });

  it("verifies a correctly-signed webhook over the RAW body", async () => {
    const { verifyFamWebhookSignature } = await import("@/lib/famgateway");
    const rawBody = JSON.stringify({
      event: "payment.success",
      status: "success",
      order_id: "fg_ABCD1234",
      amount: 499,
      utr: "420987654321",
      sender_name: "Rahul Sharma",
    });
    const good = computeWebhookSignatureForTest(rawBody, API_KEY);
    expect(verifyFamWebhookSignature(rawBody, good)).toBe(true);
  });

  it("rejects a tampered body (signature no longer matches)", async () => {
    const { verifyFamWebhookSignature } = await import("@/lib/famgateway");
    const rawBody = '{"event":"payment.success","order_id":"fg_ABCD1234","amount":499}';
    const signature = computeWebhookSignatureForTest(rawBody, API_KEY);
    // Attacker inflates the amount but keeps the old signature.
    const tampered = rawBody.replace("499", "49900");
    expect(verifyFamWebhookSignature(tampered, signature)).toBe(false);
  });

  it("rejects a signature made with the wrong secret", async () => {
    const { verifyFamWebhookSignature } = await import("@/lib/famgateway");
    const rawBody = '{"event":"payment.success","order_id":"fg_ABCD1234"}';
    const forged = computeWebhookSignatureForTest(rawBody, "fam_wrong_secret");
    expect(verifyFamWebhookSignature(rawBody, forged)).toBe(false);
  });

  it("rejects a fake signature of the right length", async () => {
    const { verifyFamWebhookSignature } = await import("@/lib/famgateway");
    expect(verifyFamWebhookSignature('{"event":"payment.success"}', "f".repeat(64))).toBe(false);
  });

  it("rejects an empty signature", async () => {
    const { verifyFamWebhookSignature } = await import("@/lib/famgateway");
    expect(verifyFamWebhookSignature('{"event":"payment.success"}', "")).toBe(false);
  });
});

describe("K.9 gateway amount ↔ paise matching", () => {
  it("matches exact rupee strings and numbers", () => {
    expect(amountMatchesPaise("499", 49900)).toBe(true);
    expect(amountMatchesPaise("499.00", 49900)).toBe(true);
    expect(amountMatchesPaise(499, 49900)).toBe(true);
    expect(amountMatchesPaise("1234.50", 123450)).toBe(true);
    expect(amountMatchesPaise("1", 100)).toBe(true);
  });

  it("rejects mismatched amounts", () => {
    expect(amountMatchesPaise("499", 4990)).toBe(false);
    expect(amountMatchesPaise("499.99", 49900)).toBe(false);
    expect(amountMatchesPaise("500", 49900)).toBe(false);
  });

  it("rejects garbage and missing amounts", () => {
    expect(amountMatchesPaise(null, 49900)).toBe(false);
    expect(amountMatchesPaise("", 49900)).toBe(false);
    expect(amountMatchesPaise("not-a-number", 49900)).toBe(false);
    expect(amountMatchesPaise(Number.NaN, 49900)).toBe(false);
  });

  it("is float-safe for exact half-rupee values", () => {
    expect(amountMatchesPaise("499.55", 49955)).toBe(true);
  });
});
