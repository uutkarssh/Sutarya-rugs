/**
 * Shipping calculation (spec Section I + Q): weight bands from admin
 * settings, free above the threshold. Pure — no I/O.
 */

export type ShippingBand = { maxKg: number | null; feePaise: number; label: string };
export type ShippingSettings = { freeThresholdPaise: number; bands: ShippingBand[] };

/** Total shipping weight in kg from product weights (grams) × quantities. */
export function cartWeightKg(weights: { weightGrams: number; quantity: number }[]): number {
  const grams = weights.reduce((sum, w) => sum + w.weightGrams * w.quantity, 0);
  return grams / 1000;
}

/**
 * Shipping fee in paise for a cart. Free when subtotal >= threshold.
 * Bands are matched in order; the first band whose maxKg covers the weight
 * applies. A band with maxKg = null is the catch-all.
 * Returns 0 when no bands are configured (owner hasn't set shipping yet —
 * free shipping until configured, logged at the call site).
 */
export function shippingFeePaise(
  subtotalPaise: number,
  weightKg: number,
  settings: ShippingSettings,
): number {
  if (settings.freeThresholdPaise > 0 && subtotalPaise >= settings.freeThresholdPaise) {
    return 0;
  }
  for (const band of settings.bands) {
    if (band.maxKg === null || weightKg <= band.maxKg) {
      return band.feePaise;
    }
  }
  const last = settings.bands[settings.bands.length - 1];
  return last ? last.feePaise : 0;
}
