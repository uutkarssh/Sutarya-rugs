/**
 * COD advance split (Fix request 2, Section 3) — PURE, no I/O.
 *
 * The server is the only place the advance is computed; the client only
 * displays the result. One clear rounding rule: the advance is ROUNDED UP to
 * the next whole rupee-paise unit (ceil), so the merchant never receives less
 * than the configured percentage. The balance is the remainder.
 */

export type CodSplit = {
  /** Amount collected online at checkout (paise). */
  advancePaise: number;
  /** Amount the courier collects on delivery (paise). */
  balanceDuePaise: number;
};

/** Minimum/maximum configurable advance percentage. 0 would mean an
 *  unverified COD order (forbidden — payment must verify), 100 is prepaid. */
export const MIN_ADVANCE_PERCENT = 1;
export const MAX_ADVANCE_PERCENT = 100;

export function clampAdvancePercent(percent: number): number {
  if (!Number.isFinite(percent)) return 40;
  return Math.min(MAX_ADVANCE_PERCENT, Math.max(MIN_ADVANCE_PERCENT, Math.round(percent)));
}

export function computeCodAdvance(totalPaise: number, advancePercent: number): CodSplit {
  if (!Number.isInteger(totalPaise) || totalPaise <= 0) {
    throw new Error(`computeCodAdvance: totalPaise must be a positive integer, got ${totalPaise}`);
  }
  const pct = clampAdvancePercent(advancePercent);
  // Round UP (ceil) — the single documented rounding rule.
  const advancePaise = Math.ceil((totalPaise * pct) / 100);
  return { advancePaise, balanceDuePaise: totalPaise - advancePaise };
}
