import { describe, expect, it } from "vitest";

import {
  formatPaise,
  parseRupeeStringToPaise,
  paiseToInputValue,
  paiseToRupees,
  rupeesToPaise,
} from "@/lib/money";

describe("money utils (spec Section G — integer paise)", () => {
  it("converts rupees to paise with rounding", () => {
    expect(rupeesToPaise(1999)).toBe(199900);
    expect(rupeesToPaise(1299.5)).toBe(129950);
    expect(rupeesToPaise(0)).toBe(0);
  });

  it("throws on non-finite rupee input", () => {
    expect(() => rupeesToPaise(Number.NaN)).toThrow();
    expect(() => rupeesToPaise(Number.POSITIVE_INFINITY)).toThrow();
  });

  it("converts paise to rupees", () => {
    expect(paiseToRupees(199900)).toBe(1999);
    expect(paiseToRupees(50)).toBe(0.5);
  });

  it("throws on non-integer paise", () => {
    expect(() => paiseToRupees(1999.5)).toThrow();
  });

  it("formats paise as Indian rupees", () => {
    expect(formatPaise(199900)).toBe("₹1,999");
    expect(formatPaise(499900)).toBe("₹4,999");
    expect(formatPaise(1499900)).toBe("₹14,999");
    expect(formatPaise(0)).toBe("₹0");
  });

  it("round-trips admin input values", () => {
    expect(paiseToInputValue(199900)).toBe("1999");
    expect(paiseToInputValue(129950)).toBe("1299.50");
    expect(parseRupeeStringToPaise("1999")).toBe(199900);
    expect(parseRupeeStringToPaise("₹1,299.50")).toBe(129950);
    expect(parseRupeeStringToPaise(" 2,999 ")).toBe(299900);
  });

  it("rejects invalid rupee strings", () => {
    expect(parseRupeeStringToPaise("")).toBeNull();
    expect(parseRupeeStringToPaise("abc")).toBeNull();
    expect(parseRupeeStringToPaise("12.345")).toBeNull();
    expect(parseRupeeStringToPaise("-5")).toBeNull();
  });
});
