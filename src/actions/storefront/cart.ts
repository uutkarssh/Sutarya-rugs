"use server";

import { z } from "zod";
import { Query } from "node-appwrite";

import { createRow, getRow, listRows, T, updateRow } from "@/lib/appwrite/tables";
import { mapCartItem, mapVariant } from "@/lib/appwrite/models";
import { getSessionUser } from "@/lib/auth/session";

/**
 * Server cart (spec Section G): guests keep a localStorage cart; on login the
 * CLIENT sends those lines here and they merge into the user's server cart,
 * so the bag survives device switches. Server actions run on the server —
 * the browser cart is read client-side and passed in as an argument.
 *
 * Cart rows are keyed by profile id ($id = profileId — one cart per user).
 * Cart item rows carry a unique [cartId, variantId] index.
 */

const guestLinesSchema = z
  .array(
    z.object({
      variantSku: z.string().min(3).max(40),
      quantity: z.number().int().min(1).max(50),
    }),
  )
  .max(50);

/** Merge guest cart lines into the logged-in user's server cart. */
export async function mergeGuestCart(
  input: unknown,
): Promise<{ ok: boolean; merged: number; error?: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, merged: 0, error: "Not signed in." };

  const parsed = guestLinesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, merged: 0, error: "Invalid cart lines." };
  const guestLines = parsed.data;
  if (guestLines.length === 0) return { ok: true, merged: 0 };

  // Only merge SKUs that still exist as active variants.
  const skus = guestLines.map((l) => l.variantSku);
  const variantRows = await listRows(T.productVariants, [Query.equal("sku", skus), Query.equal("isActive", true)]);
  const bySku = new Map(variantRows.map((v) => [v.sku as string, v.$id]));

  // Ensure the cart row exists (row id = profile id).
  const cart = await getRow(T.carts, user.id);
  const cartId = cart ? user.id : (await createRow(T.carts, user.id, { profileId: user.id })).$id;

  // Existing lines for this cart.
  const existingRows = await listRows(T.cartItems, [Query.equal("cartId", cartId)]);
  const existing = existingRows.map(mapCartItem);

  let merged = 0;
  for (const line of guestLines) {
    const variantId = bySku.get(line.variantSku);
    if (!variantId) continue;
    const current = existing.find((i) => i.variantId === variantId);
    if (current) {
      await updateRow(T.cartItems, current.id, { quantity: Math.min(50, current.quantity + line.quantity) });
    } else {
      await createRow(T.cartItems, crypto.randomUUID().replace(/-/g, ""), {
        cartId,
        variantId,
        quantity: line.quantity,
      });
    }
    merged++;
  }

  return { ok: true, merged };
}

/** Fetch the logged-in user's server cart lines (for restore on a new device). */
export async function getServerCart(): Promise<
  { ok: true; lines: { variantSku: string; quantity: number }[] } | { ok: false }
> {
  const user = await getSessionUser();
  if (!user) return { ok: false };

  const cart = await getRow(T.carts, user.id);
  if (!cart) return { ok: true, lines: [] };

  const itemRows = await listRows(T.cartItems, [Query.equal("cartId", user.id)]);
  if (itemRows.length === 0) return { ok: true, lines: [] };
  const items = itemRows.map(mapCartItem);

  const variantRows = await Promise.all(items.map((i) => getRow(T.productVariants, i.variantId)));
  const variants = variantRows.filter((r): r is NonNullable<typeof r> => r !== null).map(mapVariant).filter((v) => v.isActive);

  return {
    ok: true,
    lines: items
      .map((item) => {
        const variant = variants.find((v) => v.id === item.variantId);
        if (!variant || variant.stock <= 0) return null;
        return { variantSku: variant.sku, quantity: Math.min(item.quantity, variant.stock) };
      })
      .filter((l): l is { variantSku: string; quantity: number } => l !== null),
  };
}
