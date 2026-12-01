import { describe, expect, it } from "vitest";

import {
  canPaymentTransition,
  isAbandonedCheckout,
  isMerchantOrder,
  reservationExpiry,
  reservationState,
  STOCK_RESERVATION_MS,
} from "@/lib/orders-status";
import { computeCodAdvance, clampAdvancePercent } from "@/lib/pricing/cod";
import { decidePaymentConfirmation } from "@/lib/payment-logic";

/**
 * Fix request 2, Sections 2–3: COD advance maths (incl. the rounding rule),
 * payment-status transitions, merchant-order visibility, webhook
 * idempotency and the stock-reservation state machine.
 */

describe("S3 COD advance maths (single rounding rule: CEIL)", () => {
  it("computes the default 40% split exactly", () => {
    expect(computeCodAdvance(100000, 40)).toEqual({ advancePaise: 40000, balanceDuePaise: 60000 });
  });

  it("rounds the advance UP to the next paisa (never under-collects)", () => {
    // 40% of ₹999.99 = 399.996 → ceil = 400.00 (paise exact)
    expect(computeCodAdvance(99999, 40)).toEqual({ advancePaise: 40000, balanceDuePaise: 59999 });
    // 33% of ₹100.00 = 33.00 exact
    expect(computeCodAdvance(10000, 33)).toEqual({ advancePaise: 3300, balanceDuePaise: 6700 });
    // 25% of ₹0.03 → ceil(0.75p) = 1p
    expect(computeCodAdvance(3, 25)).toEqual({ advancePaise: 1, balanceDuePaise: 2 });
  });

  it("advance + balance always equals the total", () => {
    for (const total of [1, 99, 12345, 499900, 5000000, 123456789]) {
      for (const pct of [1, 13, 40, 67, 99, 100]) {
        const split = computeCodAdvance(total, pct);
        expect(split.advancePaise + split.balanceDuePaise).toBe(total);
        expect(split.advancePaise).toBeGreaterThan(0);
      }
    }
  });

  it("100% advance means zero balance (prepaid COD)", () => {
    expect(computeCodAdvance(4999, 100)).toEqual({ advancePaise: 4999, balanceDuePaise: 0 });
  });

  it("clamps the percent into 1..100 (0 would break verification)", () => {
    expect(clampAdvancePercent(0)).toBe(1);
    expect(clampAdvancePercent(-5)).toBe(1);
    expect(clampAdvancePercent(40)).toBe(40);
    expect(clampAdvancePercent(101)).toBe(100);
    expect(clampAdvancePercent(40.6)).toBe(41); // rounds
    expect(clampAdvancePercent(Number.NaN)).toBe(40); // safe default
  });

  it("rejects invalid totals", () => {
    expect(() => computeCodAdvance(0, 40)).toThrow();
    expect(() => computeCodAdvance(-100, 40)).toThrow();
    expect(() => computeCodAdvance(10.5, 40)).toThrow();
  });
});

describe("S3 payment status transitions", () => {
  it("PENDING → PAID (full UPI) and PENDING → PARTIALLY_PAID (COD advance)", () => {
    expect(canPaymentTransition("PENDING", "PAID")).toBe(true);
    expect(canPaymentTransition("PENDING", "PARTIALLY_PAID")).toBe(true);
    expect(canPaymentTransition("PENDING", "FAILED")).toBe(true);
  });

  it("PARTIALLY_PAID → PAID only via balance collection (or refund)", () => {
    expect(canPaymentTransition("PARTIALLY_PAID", "PAID")).toBe(true);
    expect(canPaymentTransition("PARTIALLY_PAID", "REFUNDED")).toBe(true);
    expect(canPaymentTransition("PARTIALLY_PAID", "PENDING")).toBe(false);
    expect(canPaymentTransition("PARTIALLY_PAID", "PARTIALLY_PAID")).toBe(false);
  });

  it("PAID may only move to REFUNDED; FAILED/REFUNDED are terminal", () => {
    expect(canPaymentTransition("PAID", "REFUNDED")).toBe(true);
    expect(canPaymentTransition("PAID", "PENDING")).toBe(false);
    expect(canPaymentTransition("FAILED", "PAID")).toBe(false);
    expect(canPaymentTransition("REFUNDED", "PAID")).toBe(false);
  });
});

describe("S2 merchant-order visibility", () => {
  it("PENDING_PAYMENT orders are NEVER merchant orders", () => {
    expect(isMerchantOrder({ status: "PENDING_PAYMENT", paymentStatus: "PENDING" })).toBe(false);
    expect(isMerchantOrder({ status: "PENDING_PAYMENT", paymentStatus: "FAILED" })).toBe(false);
    expect(isAbandonedCheckout({ status: "PENDING_PAYMENT", paymentStatus: "PENDING" })).toBe(true);
  });

  it("cancelled WITHOUT payment is an abandoned checkout", () => {
    expect(isMerchantOrder({ status: "CANCELLED", paymentStatus: "PENDING" })).toBe(false);
    expect(isMerchantOrder({ status: "CANCELLED", paymentStatus: "FAILED" })).toBe(false);
  });

  it("cancelled AFTER payment (refund cases) stays a real order", () => {
    expect(isMerchantOrder({ status: "CANCELLED", paymentStatus: "REFUNDED" })).toBe(true);
    expect(isMerchantOrder({ status: "CANCELLED", paymentStatus: "PAID" })).toBe(true);
  });

  it("verified orders are real: UPI full, COD advance, legacy COD", () => {
    expect(isMerchantOrder({ status: "CONFIRMED", paymentStatus: "PAID" })).toBe(true);
    expect(isMerchantOrder({ status: "CONFIRMED", paymentStatus: "PARTIALLY_PAID" })).toBe(true);
    expect(isMerchantOrder({ status: "DELIVERED", paymentStatus: "PAID" })).toBe(true);
    // Legacy COD (pre-advance flow): CONFIRMED + PENDING payment.
    expect(isMerchantOrder({ status: "CONFIRMED", paymentStatus: "PENDING" })).toBe(true);
  });
});

describe("S2 webhook / verify idempotency and amount matching (pure core)", () => {
  const base = {
    orderStatus: "PENDING_PAYMENT" as const,
    orderPaymentStatus: "PENDING" as const,
    paymentMethod: "UPI" as const,
  };

  it("confirms a full UPI payment when amounts match", () => {
    const d = decidePaymentConfirmation({ ...base, paymentAmountPaise: 499900, settledPaise: 499900 });
    expect(d.action).toBe("confirm_full");
  });

  it("confirms only the ADVANCE for COD", () => {
    const d = decidePaymentConfirmation({
      orderStatus: "PENDING_PAYMENT",
      orderPaymentStatus: "PENDING",
      paymentMethod: "COD",
      paymentAmountPaise: 200000, // the advance requested
      settledPaise: 200000,
    });
    expect(d.action).toBe("confirm_advance");
  });

  it("is idempotent: an already-verified order is never confirmed twice", () => {
    const d = decidePaymentConfirmation({
      orderStatus: "CONFIRMED",
      orderPaymentStatus: "PAID",
      paymentAmountPaise: 499900,
      settledPaise: 499900,
      paymentMethod: "UPI",
    });
    expect(d.action).toBe("already_paid");

    const d2 = decidePaymentConfirmation({
      orderStatus: "CONFIRMED",
      orderPaymentStatus: "PARTIALLY_PAID",
      paymentAmountPaise: 200000,
      settledPaise: 200000,
      paymentMethod: "COD",
    });
    expect(d2.action).toBe("already_paid");
  });

  it("refuses amount mismatches (never marked paid)", () => {
    const d = decidePaymentConfirmation({ ...base, paymentAmountPaise: 499900, settledPaise: 400000 });
    expect(d.action).toBe("amount_mismatch");
  });

  it("refuses a cancelled order", () => {
    const d = decidePaymentConfirmation({
      orderStatus: "CANCELLED",
      orderPaymentStatus: "PENDING",
      paymentAmountPaise: 499900,
      settledPaise: 499900,
      paymentMethod: "UPI",
    });
    expect(d.action).toBe("reject_cancelled");
  });

  it("legacy CONFIRMED COD order with PENDING payment needs no online confirmation", () => {
    const d = decidePaymentConfirmation({
      orderStatus: "CONFIRMED",
      orderPaymentStatus: "PENDING",
      paymentAmountPaise: 499900,
      settledPaise: 499900,
      paymentMethod: "COD",
    });
    expect(d.action).toBe("not_pending");
  });
});

describe("S2 stock reservation state machine", () => {
  const now = new Date("2026-12-01T12:00:00Z");

  it("ACTIVE inside the 15-minute window", () => {
    const order = {
      status: "PENDING_PAYMENT" as const,
      reservationExpiresAt: new Date(now.getTime() + STOCK_RESERVATION_MS - 1000),
      stockReleasedAt: null,
    };
    expect(reservationState(order, now)).toBe("ACTIVE");
  });

  it("EXPIRED after the window (release due)", () => {
    const order = {
      status: "PENDING_PAYMENT" as const,
      reservationExpiresAt: new Date(now.getTime() - 1),
      stockReleasedAt: null,
    };
    expect(reservationState(order, now)).toBe("EXPIRED");
  });

  it("RELEASED once the stock has been returned (retry must re-reserve)", () => {
    const order = {
      status: "PENDING_PAYMENT" as const,
      reservationExpiresAt: new Date(now.getTime() - 60000),
      stockReleasedAt: new Date(now.getTime() - 30000),
    };
    expect(reservationState(order, now)).toBe("RELEASED");
  });

  it("NONE for paid orders and legacy rows without a reservation", () => {
    expect(
      reservationState(
        { status: "CONFIRMED" as const, reservationExpiresAt: new Date(now.getTime() + 1000), stockReleasedAt: null },
        now,
      ),
    ).toBe("NONE");
    expect(
      reservationState({ status: "PENDING_PAYMENT" as const, reservationExpiresAt: null, stockReleasedAt: null }, now),
    ).toBe("NONE");
  });

  it("reservationExpiry is exactly 15 minutes out", () => {
    const from = new Date("2026-12-01T12:00:00Z");
    expect(reservationExpiry(from).getTime() - from.getTime()).toBe(15 * 60 * 1000);
  });
});
