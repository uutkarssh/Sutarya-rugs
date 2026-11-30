/**
 * Money utilities (spec Section B/G).
 *
 * ALL monetary amounts are stored and passed around as INTEGER PAISE
 * (1 rupee = 100 paise) so no floating-point rounding can ever corrupt a
 * price. Formatting happens only here, at the edge, right before display.
 *
 * A second currency can be added later by extending the formatter — the
 * storage layer never changes.
 */

/** Convert rupees (may be fractional) to integer paise. Throws on NaN. */
export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) {
    throw new Error(`rupeesToPaise: expected a finite number, got ${rupees}`);
  }
  return Math.round(rupees * 100);
}

/** Convert integer paise to rupees (number, e.g. 199900 -> 1999). */
export function paiseToRupees(paise: number): number {
  if (!Number.isInteger(paise)) {
    throw new Error(`paiseToRupees: expected an integer, got ${paise}`);
  }
  return paise / 100;
}

/** Format integer paise as an Indian-rupee display string, e.g. 199900 -> "₹1,999". */
export function formatPaise(paise: number): string {
  const formatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });
  return formatter.format(paiseToRupees(paise));
}

/**
 * Format integer paise for an <input type="number"> field (rupees with up to
 * two decimals), so admin forms can edit prices in rupees.
 */
export function paiseToInputValue(paise: number): string {
  return (paise / 100).toFixed(2).replace(/\.00$/, "");
}

/**
 * Parse a user-entered rupee string ("1,299.50", " 1299 ") into integer paise.
 * Returns null when the input is not a valid non-negative amount.
 */
export function parseRupeeStringToPaise(value: string): number | null {
  const cleaned = value.replace(/[₹,\s]/g, "");
  if (cleaned === "" || !/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const rupees = Number(cleaned);
  if (!Number.isFinite(rupees)) return null;
  return rupeesToPaise(rupees);
}
