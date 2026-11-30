import { describe, expect, it } from "vitest";

import { slugify, uniqueSlug } from "@/lib/slug";
import { formatOrderNumber, nextSequence, parseOrderSequence } from "@/lib/orders";
import {
  isValidIndianPincode,
  loginSchema,
  normalizeIndianMobile,
  signupSchema,
} from "@/lib/validation/auth";

describe("slug (spec Section I — clean slugs)", () => {
  it("slugifies names", () => {
    expect(slugify("Himalaya Hand-Knotted Wool Rug")).toBe("himalaya-hand-knotted-wool-rug");
    expect(slugify("  Jute & Cotton  Rug! ")).toBe("jute-cotton-rug");
    expect(slugify("Kitchen & Dining")).toBe("kitchen-dining");
  });

  it("handles unicode and long inputs", () => {
    expect(slugify("café spiceé")).toBe("cafe-spicee");
    expect(slugify("a".repeat(200))).toHaveLength(80);
    expect(slugify("!!!")).toBe("item");
  });

  it("guarantees uniqueness", () => {
    const taken = new Set(["wool-rug", "wool-rug-2"]);
    expect(uniqueSlug("wool rug", taken)).toBe("wool-rug-3");
    expect(uniqueSlug("jute rug", taken)).toBe("jute-rug");
  });
});

describe("order numbers (spec Section K.7)", () => {
  it("formats SR-YYYY-NNNNNN with the IST year", () => {
    // 2026-12-31 20:00 UTC is already 2027-01-01 01:30 IST.
    const at = new Date(Date.UTC(2026, 11, 31, 20, 0, 0));
    expect(formatOrderNumber(123, at)).toBe("SR-2027-000123");
    expect(formatOrderNumber(1)).toMatch(/^SR-\d{4}-000001$/);
  });

  it("pads to six digits", () => {
    expect(formatOrderNumber(42)).toMatch(/-000042$/);
  });

  it("rejects invalid sequences", () => {
    expect(() => formatOrderNumber(0)).toThrow();
    expect(() => formatOrderNumber(-5)).toThrow();
    expect(() => formatOrderNumber(1.5)).toThrow();
    expect(() => formatOrderNumber(1000000)).toThrow();
  });

  it("parses and finds the next sequence (MAX+1, not COUNT+1)", () => {
    expect(parseOrderSequence("SR-2026-000123")).toBe(123);
    expect(parseOrderSequence("BAD")).toBeNull();
    const existing = ["SR-2026-000001", "SR-2026-000002", "SR-2026-000010"];
    expect(nextSequence(existing)).toBe(11);
    // Year boundary: numbers from other years are ignored.
    expect(nextSequence(["SR-2025-000999"], new Date(Date.UTC(2026, 5, 1)))).toBe(1);
  });
});

describe("auth validation (spec Section L — Zod on every input)", () => {
  it("login schema validates and normalizes email", () => {
    const result = loginSchema.safeParse({ email: "  Owner@Example.COM ", password: "secret" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("owner@example.com");
    expect(loginSchema.safeParse({ email: "not-an-email", password: "" }).success).toBe(false);
  });

  it("signup enforces password length", () => {
    expect(signupSchema.safeParse({ name: "Asha", email: "a@b.co", password: "short" }).success).toBe(false);
    expect(signupSchema.safeParse({ name: "Asha", email: "a@b.co", password: "longenough1" }).success).toBe(true);
  });

  it("normalizes Indian mobile numbers", () => {
    expect(normalizeIndianMobile("9876543210")).toBe("9876543210");
    expect(normalizeIndianMobile("+91 98765 43210")).toBe("9876543210");
    expect(normalizeIndianMobile("09876543210")).toBe("9876543210");
    expect(normalizeIndianMobile("1234567890")).toBeNull();
    expect(normalizeIndianMobile("12345")).toBeNull();
  });

  it("validates Indian pincodes", () => {
    expect(isValidIndianPincode("221401")).toBe(true); // Bhadohi
    expect(isValidIndianPincode("110001")).toBe(true);
    expect(isValidIndianPincode("012345")).toBe(false);
    expect(isValidIndianPincode("1234")).toBe(false);
    expect(isValidIndianPincode("12345a")).toBe(false);
  });
});
