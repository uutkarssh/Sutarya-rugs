import { describe, expect, it } from "vitest";

import { stockChangeOutcome } from "@/lib/orders-status";

/**
 * Appwrite checkout stock verification (spec Section K.1, Appwrite port).
 * The atomic Operator.decrement(qty, min=0) silently skips when the floor
 * would be violated; the checkout classifies every variant after commit and
 * this pins the exact semantics the route relies on.
 */
describe("stockChangeOutcome", () => {
  it("APPLIED when the stock dropped by exactly the quantity", () => {
    expect(stockChangeOutcome(5, 3, 2)).toBe("APPLIED");
    expect(stockChangeOutcome(1, 0, 1)).toBe("APPLIED");
    expect(stockChangeOutcome(10, 0, 10)).toBe("APPLIED");
  });

  it("SKIPPED when the stock is unchanged (floor-guarded decrement raced)", () => {
    expect(stockChangeOutcome(1, 1, 2)).toBe("SKIPPED");
    expect(stockChangeOutcome(0, 0, 1)).toBe("SKIPPED");
  });

  it("ANOMALY for any other drift (treated as a conflict, never trusted)", () => {
    expect(stockChangeOutcome(5, 4, 2)).toBe("ANOMALY");
    expect(stockChangeOutcome(5, 6, 2)).toBe("ANOMALY");
    expect(stockChangeOutcome(5, 0, 2)).toBe("ANOMALY");
  });

  it("can never report APPLIED when the decrement would have gone below zero", () => {
    // base < quantity means a floor-guarded decrement cannot have applied.
    for (let base = 0; base < 3; base++) {
      for (let after = 0; after <= base; after++) {
        if (after === base) continue; // unchanged -> SKIPPED
        expect(stockChangeOutcome(base, after, 5)).not.toBe("APPLIED");
      }
    }
  });
});
