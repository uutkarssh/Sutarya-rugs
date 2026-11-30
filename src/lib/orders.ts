/**
 * Order number utilities (spec Section K.7).
 * Format: SR-YYYY-NNNNNN — readable, unique, year in IST.
 * The number alone is NEVER sufficient for tracking (email/phone also
 * required). Uniqueness is enforced by the DB; generation happens in a
 * transaction with retry (Phase 5).
 */

/** Format a sequence number into SR-YYYY-NNNNNN using the IST year. */
export function formatOrderNumber(sequence: number, at: Date = new Date()): string {
  if (!Number.isInteger(sequence) || sequence <= 0) {
    throw new Error(`formatOrderNumber: sequence must be a positive integer, got ${sequence}`);
  }
  if (sequence > 999999) {
    throw new Error(`formatOrderNumber: sequence ${sequence} exceeds 6 digits`);
  }
  const istYear = new Date(at.getTime() + 5.5 * 60 * 60 * 1000).getUTCFullYear();
  return `SR-${istYear}-${String(sequence).padStart(6, "0")}`;
}

/** Parse the sequence back out of an order number (for MAX+1 generation). */
export function parseOrderSequence(orderNumber: string): number | null {
  const match = /^SR-(\d{4})-(\d{6})$/.exec(orderNumber);
  if (!match) return null;
  const seq = Number(match[2]);
  return Number.isInteger(seq) && seq > 0 ? seq : null;
}

/** Next sequence from the highest existing number for the current IST year. */
export function nextSequence(existingNumbers: string[], at: Date = new Date()): number {
  const istYear = new Date(at.getTime() + 5.5 * 60 * 60 * 1000).getUTCFullYear();
  const prefix = `SR-${istYear}-`;
  const max = existingNumbers
    .filter((n) => n.startsWith(prefix))
    .reduce((acc, n) => Math.max(acc, parseOrderSequence(n) ?? 0), 0);
  return max + 1;
}
