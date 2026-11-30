"use server";

import { z } from "zod";

import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";

/** Wishlist actions (spec Section I): requires an account. */

const toggleSchema = z.object({ productId: z.string().cuid() }).strict();

/** Adds or removes a product; returns the new wishlisted state. */
export async function toggleWishlist(
  input: unknown,
): Promise<{ ok: true; wishlisted: boolean } | { ok: false; error: string; needsLogin?: boolean }> {
  const user = await getSessionUser();
  if (!user) {
    return { ok: false, error: "Please sign in to use your wishlist.", needsLogin: true };
  }

  const parsed = toggleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid product." };

  const product = await db.product.findUnique({ where: { id: parsed.data.productId }, select: { id: true } });
  if (!product) return { ok: false, error: "Product not found." };

  const existing = await db.wishlistItem.findUnique({
    where: { profileId_productId: { profileId: user.id, productId: parsed.data.productId } },
  });

  if (existing) {
    await db.wishlistItem.delete({ where: { id: existing.id } });
    return { ok: true, wishlisted: false };
  }
  await db.wishlistItem.create({ data: { profileId: user.id, productId: parsed.data.productId } });
  return { ok: true, wishlisted: true };
}

/** Product ids wishlisted by the current user (for the product page heart). */
export async function getWishlistState(productIds: string[]): Promise<string[]> {
  if (productIds.length === 0) return [];
  const user = await getSessionUser();
  if (!user) return [];
  const rows = await db.wishlistItem.findMany({
    where: { profileId: user.id, productId: { in: productIds } },
    select: { productId: true },
  });
  return rows.map((r) => r.productId);
}
