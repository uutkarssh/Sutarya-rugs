"use server";

import { z } from "zod";
import { Query } from "node-appwrite";

import { createRow, deleteRow, getRow, listRows, T } from "@/lib/appwrite/tables";
import { ROW_ID_PATTERN } from "@/lib/appwrite/tables";
import { getSessionUser } from "@/lib/auth/session";

/** Wishlist actions (spec Section I): requires an account.
 *  Unique [profileId, productId] index keeps one row per pair. */

const toggleSchema = z.object({ productId: z.string().regex(ROW_ID_PATTERN, "Invalid product") }).strict();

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

  const product = await getRow(T.products, parsed.data.productId);
  if (!product) return { ok: false, error: "Product not found." };

  const existing = await listRows(T.wishlistItems, [
    Query.equal("profileId", user.id),
    Query.equal("productId", parsed.data.productId),
    Query.limit(1),
  ], { all: false });

  if (existing.length > 0) {
    await deleteRow(T.wishlistItems, existing[0].$id);
    return { ok: true, wishlisted: false };
  }
  await createRow(T.wishlistItems, crypto.randomUUID().replace(/-/g, ""), {
    profileId: user.id,
    productId: parsed.data.productId,
  });
  return { ok: true, wishlisted: true };
}

/** Product ids wishlisted by the current user (for the product page heart). */
export async function getWishlistState(productIds: string[]): Promise<string[]> {
  if (productIds.length === 0) return [];
  const user = await getSessionUser();
  if (!user) return [];
  const rows = await listRows(T.wishlistItems, [
    Query.equal("profileId", user.id),
    Query.equal("productId", productIds),
  ]);
  return rows.map((r) => r.productId as string);
}
