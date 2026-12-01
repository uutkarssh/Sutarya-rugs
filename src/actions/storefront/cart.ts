"use server";

import { z } from "zod";
import { Query } from "node-appwrite";

import { createRow, deleteRow, getRow, listRows, T, updateRow } from "@/lib/appwrite/tables";
import { mapCartItem, mapProduct, mapVariant } from "@/lib/appwrite/models";
import { getSessionUser } from "@/lib/auth/session";
import type { CartLine } from "@/lib/cart-store";

/**
 * Server cart (spec Section G): the localStorage cart is the single source of
 * truth the UI reads; while a user is signed in, CartSync MIRRORS it here so
 * the bag can be restored on a new device. Sync semantics are REPLACE, not
 * add — quantities are set to exactly what the local cart holds, and lines
 * absent from the local cart are removed. (The previous add-then-clear-local
 * flow emptied the visible cart seconds after adding an item while signed in
 * — the reported "cart item disappears" bug.)
 */
const guestLinesSchema = z
  .array(
    z.object({
      variantSku: z.string().min(3).max(40),
      quantity: z.number().int().min(1).max(50),
    }),
  )
  .max(50);

/**
 * Mirror the client cart into the signed-in user's server cart.
 * An EMPTY array clears the server cart (the shopper emptied their bag);
 * CartSync only sends an empty array when the user deliberately emptied it.
 */
export async function mergeGuestCart(
  input: unknown,
): Promise<{ ok: boolean; merged: number; error?: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, merged: 0, error: "Not signed in." };

  const parsed = guestLinesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, merged: 0, error: "Invalid cart lines." };
  const clientLines = parsed.data;

  // Only keep SKUs that still exist as active variants.
  const skus = clientLines.map((l) => l.variantSku);
  const variantRows = skus.length
    ? await listRows(T.productVariants, [Query.equal("sku", skus), Query.equal("isActive", true)])
    : [];
  const bySku = new Map(variantRows.map((v) => [v.sku as string, v.$id]));

  // Ensure the cart row exists (row id = profile id).
  const cart = await getRow(T.carts, user.id);
  const cartId = cart ? user.id : (await createRow(T.carts, user.id, { profileId: user.id })).$id;

  // Existing lines for this cart.
  const existingRows = await listRows(T.cartItems, [Query.equal("cartId", cartId)]);
  const existing = existingRows.map(mapCartItem);

  // REPLACE semantics: the incoming lines ARE the cart.
  const wantedVariantIds = new Set(clientLines.map((l) => bySku.get(l.variantSku)).filter((v): v is string => !!v));

  let merged = 0;
  for (const line of clientLines) {
    const variantId = bySku.get(line.variantSku);
    if (!variantId) continue;
    const current = existing.find((i) => i.variantId === variantId);
    if (current) {
      if (current.quantity !== line.quantity) {
        await updateRow(T.cartItems, current.id, { quantity: Math.min(50, line.quantity) });
      }
    } else {
      await createRow(T.cartItems, crypto.randomUUID().replace(/-/g, ""), {
        cartId,
        variantId,
        quantity: line.quantity,
      });
    }
    merged++;
  }

  // Remove server lines the local cart no longer has.
  for (const item of existing) {
    if (!wantedVariantIds.has(item.variantId)) {
      await deleteRow(T.cartItems, item.id);
    }
  }

  return { ok: true, merged };
}

/**
 * Fetch the signed-in user's server cart as full display lines (name, image,
 * price included) so a restore on a new device renders exactly like a local
 * cart. Prices are display-only — checkout recomputes everything server-side
 * (spec Section K.1).
 */
export async function getServerCart(): Promise<
  | { ok: true; lines: (Omit<CartLine, "quantity"> & { quantity: number })[] }
  | { ok: false }
> {
  const user = await getSessionUser();
  if (!user) return { ok: false };

  const cart = await getRow(T.carts, user.id);
  if (!cart) return { ok: true, lines: [] };

  const itemRows = await listRows(T.cartItems, [Query.equal("cartId", user.id)]);
  if (itemRows.length === 0) return { ok: true, lines: [] };
  const items = itemRows.map(mapCartItem);

  const variantRows = await listRows(T.productVariants, [
    Query.equal("$id", items.map((i) => i.variantId)),
  ]);
  const variants = variantRows.map(mapVariant).filter((v) => v.isActive);
  const variantById = new Map(variants.map((v) => [v.id, v]));

  const productRows = variants.length
    ? await listRows(T.products, [Query.equal("$id", variants.map((v) => v.productId))])
    : [];
  const products = productRows.map(mapProduct);
  const productById = new Map(products.map((p) => [p.id, p]));

  const imageRows = products.length
    ? await listRows(T.productImages, [Query.equal("isPrimary", true)])
    : [];
  const imageByProduct = new Map(imageRows.map((img) => [img.productId as string, img]));

  const lines: (Omit<CartLine, "quantity"> & { quantity: number })[] = [];
  for (const item of items) {
    const variant = variantById.get(item.variantId);
    if (!variant || variant.stock <= 0) continue;
    const product = productById.get(variant.productId);
    const image = product ? imageByProduct.get(product.id) : undefined;
    lines.push({
      productSlug: product?.slug ?? "",
      productName: product?.name ?? "Saved item",
      variantSku: variant.sku,
      variantLabel: variant.label,
      imageUrl: image ? (image.url as string) : null,
      pricePaise: variant.pricePaise,
      quantity: Math.min(item.quantity, variant.stock),
    });
  }

  return { ok: true, lines };
}
