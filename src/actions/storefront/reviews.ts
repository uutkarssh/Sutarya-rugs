"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";

/**
 * Review submission (spec Section G): one review per profile per product,
 * only for DELIVERED purchases containing that product. All checks run
 * server-side — never trust the client's claim of eligibility.
 */

const reviewSchema = z
  .object({
    productId: z.string().cuid(),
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

  const product = await db.product.findUnique({ where: { id: d.productId }, select: { id: true, slug: true } });
  if (!product) return { ok: false, error: "Product not found." };

  const existing = await db.review.findUnique({
    where: { profileId_productId: { profileId: user.id, productId: d.productId } },
  });
  if (existing) return { ok: false, error: "You have already reviewed this product." };

  // Verified buyer: a DELIVERED order of this profile containing the product.
  const delivered = await db.order.findFirst({
    where: {
      profileId: user.id,
      status: "DELIVERED",
      items: { some: { variant: { productId: d.productId } } },
    },
    select: { id: true },
  });
  if (!delivered) {
    return { ok: false, error: "You can review this rug once your order has been delivered." };
  }

  await db.review.create({
    data: {
      productId: d.productId,
      profileId: user.id,
      rating: d.rating,
      title: d.title || null,
      body: d.body,
      status: "PENDING", // moderation before display (spec Section J)
    },
  });

  revalidatePath(`/products/${product.slug}`);
  return { ok: true, status: "PENDING" };
}
