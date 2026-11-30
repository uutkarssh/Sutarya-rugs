/**
 * Order total computation (spec Section K.1 — never trust the client).
 * Pure given: server-fetched unit prices, coupon result and shipping fee.
 * Integer paise throughout.
 */

export type TotalsLine = { unitPricePaise: number; quantity: number };

export type Totals = {
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  totalPaise: number;
};

export function computeTotals(
  lines: TotalsLine[],
  opts: { discountPaise: number; shippingPaise: number },
): Totals {
  const subtotalPaise = lines.reduce((sum, l) => sum + l.unitPricePaise * l.quantity, 0);
  // The discount was validated against the same subtotal; clamp anyway.
  const discountPaise = Math.max(0, Math.min(opts.discountPaise, subtotalPaise));
  // Free shipping applies on the discounted amount in most stores; we keep
  // it on the pre-discount subtotal (simpler and announced as such).
  const shippingPaise = opts.shippingPaise;
  const totalPaise = subtotalPaise - discountPaise + shippingPaise;
  return { subtotalPaise, discountPaise, shippingPaise, totalPaise };
}

/** COD eligibility (spec Section K.5): flag on, under limit, serviceable. */
export function isCodEligible(opts: {
  codEnabled: boolean;
  codMaxOrderPaise: number;
  totalPaise: number;
  pincodeServiceable: boolean;
}): { eligible: boolean; reason?: string } {
  if (!opts.codEnabled) return { eligible: false, reason: "Cash on Delivery is currently disabled." };
  if (!opts.pincodeServiceable) return { eligible: false, reason: "COD is not available for this pincode." };
  if (opts.totalPaise > opts.codMaxOrderPaise) {
    return { eligible: false, reason: `COD is available on orders up to ₹${(opts.codMaxOrderPaise / 100).toLocaleString("en-IN")}.` };
  }
  return { eligible: true };
}
