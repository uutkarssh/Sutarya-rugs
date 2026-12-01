import { z } from "zod";

import { WEAVE_TYPES } from "@/lib/constants";
import { parseRupeeStringToPaise } from "@/lib/money";

/**
 * Admin catalogue validation (spec Section L: Zod on every server action,
 * reject unknown fields). These schemas parse the product/collection form
 * payloads. Money arrives as rupee strings and is converted to integer
 * paise server-side — never trusted from the client as numbers.
 */

const skuRegex = /^[A-Za-z0-9-]{3,40}$/;
const httpsOrLocalPath = /^(https:\/\/[\w.-]+(\/[\w\-./%]*)?|\/[\w\-./%]*)$/;

export const productImageInput = z.object({
  url: z.string().trim().min(1).max(2048).refine((v) => httpsOrLocalPath.test(v), "Image URL must be https or a site-relative path"),
  alt: z.string().trim().max(200).default(""),
  isPrimary: z.boolean().default(false),
});

export const productVariantInput = z.object({
  sku: z
    .string()
    .trim()
    .regex(skuRegex, "SKU: 3–40 letters, digits or dashes")
    .toUpperCase(),
  label: z.string().trim().min(1, "Variant label required (e.g. “5 x 8 ft”)").max(60),
  widthCm: z.coerce.number().int().min(0).max(1000).default(0),
  lengthCm: z.coerce.number().int().min(0).max(1000).default(0),
  pricePaise: z.number().int().min(100, "Price must be at least ₹1").max(1000000000),
  compareAtPaise: z.number().int().min(0).max(1000000000).nullable(),
  stock: z.coerce.number().int().min(0).max(100000),
});

export const productInput = z
  .object({
    name: z.string().trim().min(2, "Product name is required").max(160),
    slug: z.string().trim().max(90).optional().or(z.literal("")),
    // Appwrite row id (20-char hex or custom id) — NOT a Prisma cuid. The old
    // .cuid() check rejected every real Appwrite collection id (they can start
    // with a digit), which broke product creation after the migration.
    collectionId: z.string().min(1, "Choose a collection").regex(/^[a-zA-Z0-9_-]{1,64}$/, "Invalid collection"),
    shortDescription: z.string().trim().max(300).optional().or(z.literal("")),
    description: z.string().trim().max(20000).optional().or(z.literal("")),
    material: z.string().trim().max(80).optional().or(z.literal("")),
    weaveType: z.enum(WEAVE_TYPES).default("OTHER"),
    origin: z.string().trim().max(120).optional().or(z.literal("")),
    colors: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
    tags: z.array(z.string().trim().min(1).max(40)).max(16).default([]),
    careInstructions: z.string().trim().max(2000).optional().or(z.literal("")),
    weightGrams: z.coerce.number().int().min(0).max(10000000).default(0),
    isActive: z.boolean().default(true),
    isFeatured: z.boolean().default(false),
    isNew: z.boolean().default(false),
    seoTitle: z.string().trim().max(200).optional().or(z.literal("")),
    seoDescription: z.string().trim().max(320).optional().or(z.literal("")),
    seoNoindex: z.boolean().optional(),
    ogImage: z.string().trim().max(2048).optional().or(z.literal("")),
    variants: z.array(productVariantInput).min(1, "At least one variant with a price is required").max(24),
    images: z.array(productImageInput).max(10).default([]),
  })
  .strict()
  .superRefine((data, ctx) => {
    // Unique SKUs within the product.
    const skus = data.variants.map((v) => v.sku);
    if (new Set(skus).size !== skus.length) {
      ctx.addIssue({ code: "custom", message: "Variant SKUs must be unique", path: ["variants"] });
    }
    // Unique variant labels.
    const labels = data.variants.map((v) => v.label);
    if (new Set(labels).size !== labels.length) {
      ctx.addIssue({ code: "custom", message: "Variant labels must be unique", path: ["variants"] });
    }
    // compareAt must exceed price when set.
    for (const [i, v] of data.variants.entries()) {
      if (v.compareAtPaise !== null && v.compareAtPaise <= v.pricePaise) {
        ctx.addIssue({
          code: "custom",
          message: "Compare-at price must be higher than the price",
          path: ["variants", i, "compareAtPaise"],
        });
      }
    }
    // At most one primary image; first image is primary if none chosen.
    if (data.images.filter((i) => i.isPrimary).length > 1) {
      ctx.addIssue({ code: "custom", message: "Only one image can be primary", path: ["images"] });
    }
  });

export type ProductInput = z.infer<typeof productInput>;

export const collectionInput = z
  .object({
    name: z.string().trim().min(2, "Collection name is required").max(80),
    slug: z.string().trim().max(90).optional().or(z.literal("")),
    group: z.enum(["RUGS", "HANDICRAFTS"]),
    description: z.string().trim().max(500).optional().or(z.literal("")),
    imageUrl: z
      .string()
      .trim()
      .max(2048)
      .refine((v) => v === "" || httpsOrLocalPath.test(v), "Image URL must be https or a site-relative path")
      .optional()
      .or(z.literal("")),
    sortOrder: z.coerce.number().int().min(0).max(999).default(0),
    isActive: z.boolean().default(true),
    seoTitle: z.string().trim().max(200).optional().or(z.literal("")),
    seoDescription: z.string().trim().max(320).optional().or(z.literal("")),
    seoNoindex: z.boolean().optional(),
    ogImage: z.string().trim().max(2048).optional().or(z.literal("")),
  })
  .strict();

export type CollectionInput = z.infer<typeof collectionInput>;

/** Parse a rupee string from a form into paise, with a clear error path. */
export function parsePriceField(value: string | undefined | null, field: string): { ok: true; paise: number } | { ok: false; error: string } {
  if (value === undefined || value === null || value === "") return { ok: false, error: `${field} is required` };
  const paise = parseRupeeStringToPaise(value);
  if (paise === null) return { ok: false, error: `${field}: enter a valid amount like 1999 or 1999.50` };
  return { ok: true, paise };
}
