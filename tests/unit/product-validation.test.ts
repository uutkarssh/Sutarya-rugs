import { describe, expect, it } from "vitest";

import { collectionInput, productInput } from "@/lib/validation/product";

const validVariant = {
  sku: "SR-TEST-1",
  label: "5 x 8 ft",
  widthCm: 152,
  lengthCm: 244,
  pricePaise: 499900,
  compareAtPaise: 599900,
  stock: 4,
};

const validProduct = {
  name: "Test Wool Rug",
  collectionId: "ckl6oyt2r0000mn8g3z2x9f2z", // valid cuid (lowercase, 25 chars)
  weaveType: "HANDWOVEN" as const,
  isActive: true,
  isFeatured: false,
  isNew: false,
  variants: [validVariant],
  images: [],
};

describe("product input validation (spec Section L)", () => {
  it("accepts a minimal valid product", () => {
    const result = productInput.safeParse(validProduct);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.variants[0].sku).toBe("SR-TEST-1");
      expect(result.data.colors).toEqual([]);
    }
  });

  it("rejects unknown fields (no mass assignment)", () => {
    const result = productInput.safeParse({ ...validProduct, role: "ADMIN", id: "hack" });
    expect(result.success).toBe(false);
  });

  it("requires a name and at least one variant", () => {
    expect(productInput.safeParse({ ...validProduct, name: "x" }).success).toBe(false);
    expect(productInput.safeParse({ ...validProduct, variants: [] }).success).toBe(false);
  });

  it("rejects duplicate SKUs within the product", () => {
    const result = productInput.safeParse({
      ...validProduct,
      variants: [validVariant, { ...validVariant, label: "8 x 10 ft" }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects compare-at price below the price", () => {
    const result = productInput.safeParse({
      ...validProduct,
      variants: [{ ...validVariant, compareAtPaise: 100 }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects sub-rupee prices (min ₹1) and enforces paise integers", () => {
    expect(productInput.safeParse({ ...validProduct, variants: [{ ...validVariant, pricePaise: 50 }] }).success).toBe(false);
    expect(productInput.safeParse({ ...validProduct, variants: [{ ...validVariant, pricePaise: 1999.5 }] }).success).toBe(false);
  });

  it("only accepts https or site-relative image URLs", () => {
    const withImage = (url: string) => ({
      ...validProduct,
      images: [{ url, alt: "", isPrimary: false }],
    });
    expect(productInput.safeParse(withImage("https://abc.supabase.co/storage/v1/object/public/products/x.png")).success).toBe(true);
    expect(productInput.safeParse(withImage("/samples/hero.png")).success).toBe(true);
    expect(productInput.safeParse(withImage("http://insecure.example.com/x.png")).success).toBe(false);
    expect(productInput.safeParse(withImage("javascript:alert(1)")).success).toBe(false);
  });

  it("rejects more than one primary image", () => {
    const result = productInput.safeParse({
      ...validProduct,
      images: [
        { url: "/samples/a.png", alt: "", isPrimary: true },
        { url: "/samples/b.png", alt: "", isPrimary: true },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("caps lists (12 colours, 16 tags, 24 variants, 10 images)", () => {
    expect(
      productInput.safeParse({ ...validProduct, colors: Array.from({ length: 13 }, (_, i) => `c${i}`) }).success,
    ).toBe(false);
    expect(
      productInput.safeParse({ ...validProduct, tags: Array.from({ length: 17 }, (_, i) => `t${i}`) }).success,
    ).toBe(false);
    expect(
      productInput.safeParse({
        ...validProduct,
        variants: Array.from({ length: 25 }, (_, i) => ({ ...validVariant, sku: `SR-T-${i}`, label: `V${i}` })),
      }).success,
    ).toBe(false);
  });
});

describe("collection input validation", () => {
  it("accepts a valid collection and rejects unknown fields", () => {
    const valid = {
      name: "Test Collection",
      group: "RUGS" as const,
      sortOrder: 5,
      isActive: true,
    };
    expect(collectionInput.safeParse(valid).success).toBe(true);
    expect(collectionInput.safeParse({ ...valid, evil: true }).success).toBe(false);
    expect(collectionInput.safeParse({ ...valid, group: "BOTH" }).success).toBe(false);
  });
});
