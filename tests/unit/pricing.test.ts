import { describe, expect, it } from "vitest";

import { computeTotals, isCodEligible } from "@/lib/pricing/totals";
import { cartWeightKg, shippingFeePaise, type ShippingBand } from "@/lib/pricing/shipping";
import { validateCoupon, type CouponData } from "@/lib/pricing/coupons";

describe("K.9 price calculation (integer paise)", () => {
  const lines = [
    { unitPricePaise: 499900, quantity: 1 },
    { unitPricePaise: 129900, quantity: 2 },
  ]; // 4999 + 259.8×2? no: 1299×2 → subtotal 759700

  it("computes subtotal, discount, shipping and total exactly", () => {
    const totals = computeTotals(lines, { discountPaise: 50000, shippingPaise: 9900 });
    expect(totals.subtotalPaise).toBe(499900 + 129900 * 2);
    expect(totals.discountPaise).toBe(50000);
    expect(totals.shippingPaise).toBe(9900);
    expect(totals.totalPaise).toBe(totals.subtotalPaise - 50000 + 9900);
  });

  it("clamps discount to the subtotal (never negative total)", () => {
    const totals = computeTotals([{ unitPricePaise: 10000, quantity: 1 }], { discountPaise: 999999, shippingPaise: 0 });
    expect(totals.discountPaise).toBe(10000);
    expect(totals.totalPaise).toBe(0);
  });

  it("produces integer paise with no float drift", () => {
    const totals = computeTotals(
      [{ unitPricePaise: 33333, quantity: 3 }, { unitPricePaise: 777, quantity: 7 }],
      { discountPaise: 12345, shippingPaise: 6789 },
    );
    for (const value of [totals.subtotalPaise, totals.discountPaise, totals.shippingPaise, totals.totalPaise]) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  it("COD eligibility follows admin flag, limit and serviceability", () => {
    const base = { codEnabled: true, codMaxOrderPaise: 5000000, pincodeServiceable: true };
    expect(isCodEligible({ ...base, totalPaise: 4999900 }).eligible).toBe(true);
    expect(isCodEligible({ ...base, totalPaise: 5000001 }).eligible).toBe(false);
    expect(isCodEligible({ ...base, codEnabled: false, totalPaise: 100 }).eligible).toBe(false);
    expect(isCodEligible({ ...base, pincodeServiceable: false, totalPaise: 100 }).eligible).toBe(false);
  });
});

describe("K.9 shipping by weight band", () => {
  const bands: ShippingBand[] = [
    { maxKg: 2, feePaise: 9900, label: "Up to 2 kg" },
    { maxKg: 5, feePaise: 14900, label: "2 – 5 kg" },
    { maxKg: 20, feePaise: 24900, label: "5 – 20 kg" },
    { maxKg: null, feePaise: 39900, label: "Above 20 kg" },
  ];
  const settings = { freeThresholdPaise: 499900, bands };

  it("sums product weights in kg", () => {
    expect(cartWeightKg([{ weightGrams: 1500, quantity: 2 }, { weightGrams: 500, quantity: 1 }])).toBeCloseTo(3.5);
  });

  it("charges the matching band", () => {
    expect(shippingFeePaise(100000, 1.5, settings)).toBe(9900);
    expect(shippingFeePaise(100000, 3.9, settings)).toBe(14900);
    expect(shippingFeePaise(100000, 19.9, settings)).toBe(24900);
    expect(shippingFeePaise(100000, 40, settings)).toBe(39900);
  });

  it("is free at or above the threshold", () => {
    expect(shippingFeePaise(499900, 30, settings)).toBe(0);
    expect(shippingFeePaise(600000, 30, settings)).toBe(0);
    expect(shippingFeePaise(499899, 30, settings)).toBe(39900);
  });

  it("returns 0 (free) when no bands are configured", () => {
    expect(shippingFeePaise(100, 5, { freeThresholdPaise: 0, bands: [] })).toBe(0);
  });
});

describe("K.9 coupon rules", () => {
  const base: CouponData = {
    code: "WELCOME10",
    type: "PERCENT",
    value: 10,
    minOrderPaise: 100000,
    maxDiscountPaise: null,
    usageLimit: null,
    usedCount: 0,
    startsAt: null,
    expiresAt: null,
    isActive: true,
  };
  const now = new Date("2026-06-15T12:00:00Z");

  it("applies percent coupons with integer floor math", () => {
    const result = validateCoupon({ ...base }, 199999, now);
    expect(result).toEqual({ ok: true, discountPaise: 19999 });
  });

  it("caps percent coupons at maxDiscountPaise", () => {
    const result = validateCoupon({ ...base, maxDiscountPaise: 15000 }, 199999, now);
    expect(result).toEqual({ ok: true, discountPaise: 15000 });
  });

  it("applies flat coupons in paise", () => {
    const result = validateCoupon({ ...base, type: "FLAT", value: 25000 }, 199999, now);
    expect(result).toEqual({ ok: true, discountPaise: 25000 });
  });

  it("rejects inactive, future, expired, exhausted and under-minimum coupons", () => {
    expect(validateCoupon({ ...base, isActive: false }, 500000, now).ok).toBe(false);
    expect(validateCoupon({ ...base, startsAt: new Date("2026-07-01T00:00:00Z") }, 500000, now).ok).toBe(false);
    expect(validateCoupon({ ...base, expiresAt: new Date("2026-01-01T00:00:00Z") }, 500000, now).ok).toBe(false);
    expect(validateCoupon({ ...base, usageLimit: 5, usedCount: 5 }, 500000, now).ok).toBe(false);
    expect(validateCoupon({ ...base, minOrderPaise: 500000 }, 499999, now).ok).toBe(false);
  });

  it("never discounts more than the subtotal", () => {
    const result = validateCoupon({ ...base, type: "FLAT", value: 99999999, minOrderPaise: 0 }, 50000, now);
    expect(result).toEqual({ ok: true, discountPaise: 50000 });
  });

  it("rejects invalid percent values", () => {
    expect(validateCoupon({ ...base, value: 0 }, 500000, now).ok).toBe(false);
    expect(validateCoupon({ ...base, value: 101 }, 500000, now).ok).toBe(false);
  });
});
