"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Query } from "node-appwrite";

import { createRow, getRow, listRows, T } from "@/lib/appwrite/tables";
import { ROW_ID_PATTERN } from "@/lib/appwrite/tables";
import { mapOrder, mapOrderItem, mapVariant } from "@/lib/appwrite/models";
import { getSessionUser } from "@/lib/auth/session";

/**
 * Review submission (spec Section G): one review per profile per product,
 * only for DELIVERED purchases containing that product. All checks run
 * server-side — never trust the client's claim of eligibility.
 */

const reviewSchema = z
  .object({
    productId: z.string().regex(ROW_ID_PATTERN, "Invalid product"),
    rating: z.number().int().min(1).max(5),
    title: z.string().trim().max(120).optional().or(z.literal("")),
    body: z.string().trim().min(10, "Reviews need at least 10 characters").max(4000),
  })
  .strict();

export async function submitReview(
  payload: unknown,
): Promise<{ ok: true; status: "PENDING" } | { ok: false; error: string; needsLogin?: boolean }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to write a review.", needsLogin: true };

  const parsed = reviewSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid review." };
  const d = parsed.data;

  const productRow = await getRow(T.products, d.productId);
  if (!productRow) return { ok: false, error: "Product not found." };
  const productSlug = productRow.slug as string;

  const existing = await listRows(T.reviews, [
    Query.equal("profileId", user.id),
    Query.equal("productId", d.productId),
    Query.limit(1),
  ], { all: false });
  if (existing.length > 0) return { ok: false, error: "You have already reviewed this product." };

  // Verified buyer: a DELIVERED order of this profile containing the product.
  // orders(profileId, DELIVERED) → orderItems(orderId in …) → variants(productId).
  const orderRows = await listRows(T.orders, [
    Query.equal("profileId", user.id),
    Query.equal("status", "DELIVERED"),
  ]);
  const delivered = orderRows.map(mapOrder);
  if (delivered.length === 0) {
    return { ok: false, error: "You can review this rug once your order has been delivered." };
  }
  const itemRows = await listRows(T.orderItems, [Query.equal("orderId", delivered.map((o) => o.id))]);
  const items = itemRows.map(mapOrderItem).filter((i) => i.variantId);
  const variantRows = await Promise.all([...new Set(items.map((i) => i.variantId!))].map((id) => getRow(T.productVariants, id)));
  const variants = variantRows.filter((r): r is NonNullable<typeof r> => r !== null).map(mapVariant);

  const bought = items.some((item) => {
    const variant = variants.find((v) => v.id === item.variantId);
    return variant?.productId === d.productId;
  });
  if (!bought) {
    return { ok: false, error: "You can review this rug once your order has been delivered." };
  }

  await createRow(T.reviews, crypto.randomUUID().replace(/-/g, ""), {
    productId: d.productId,
    profileId: user.id,
    rating: d.rating,
    title: d.title || null,
    body: d.body,
    photos: [],
    status: "PENDING", // moderation before display (spec Section J)
  });

  revalidatePath(`/products/${productSlug}`);
  return { ok: true, status: "PENDING" };
}
