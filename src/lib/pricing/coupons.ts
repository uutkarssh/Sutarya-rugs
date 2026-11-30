/**
 * Coupon rules (spec Section K.6). Pure logic; persistence and the atomic
 * usage increment live in the checkout route.
 *
 * All money is integer paise. Percent coupons take 1–100 and may be capped
 * by maxDiscountPaise; flat coupons store their value in paise.
 */

export type CouponData = {
  code: string;
  type: "PERCENT" | "FLAT";
  value: number;
  minOrderPaise: number;
  maxDiscountPaise: number | null;
  usageLimit: number | null;
  usedCount: number;
  startsAt: Date | null;
  expiresAt: Date | null;
  isActive: boolean;
};

export type CouponValidation =
  | { ok: true; discountPaise: number }
  | { ok: false; error: string };

export function validateCoupon(coupon: CouponData, subtotalPaise: number, now: Date = new Date()): CouponValidation {
  if (!coupon.isActive) {
    return { ok: false, error: "This coupon is not active." };
  }
  if (coupon.startsAt && now < coupon.startsAt) {
    return { ok: false, error: "This coupon is not active yet." };
  }
  if (coupon.expiresAt && now > coupon.expiresAt) {
    return { ok: false, error: "This coupon has expired." };
  }
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    return { ok: false, error: "This coupon has been fully redeemed." };
  }
  if (subtotalPaise < coupon.minOrderPaise) {
    return { ok: false, error: `This coupon needs a minimum order of ₹${(coupon.minOrderPaise / 100).toLocaleString("en-IN")}.` };
  }

  let discountPaise: number;
  if (coupon.type === "PERCENT") {
    if (coupon.value < 1 || coupon.value > 100) {
      return { ok: false, error: "Invalid coupon." };
    }
    discountPaise = Math.floor((subtotalPaise * coupon.value) / 100);
    if (coupon.maxDiscountPaise !== null) {
      discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
    }
  } else {
    discountPaise = coupon.value;
    if (coupon.maxDiscountPaise !== null) {
      discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
    }
  }

  // Never discount below zero, and never more than the subtotal.
  discountPaise = Math.max(0, Math.min(discountPaise, subtotalPaise));
  return { ok: true, discountPaise };
}
