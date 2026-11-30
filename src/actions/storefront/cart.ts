"use server";

import { z } from "zod";

import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";

/**
 * Server cart (spec Section G): guests keep a localStorage cart; on login the
 * CLIENT sends those lines here and they merge into the user's server cart,
 * so the bag survives device switches. Server actions run on the server —
 * the browser cart is read client-side and passed in as an argument.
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
  const variants = await db.productVariant.findMany({
    where: { sku: { in: guestLines.map((l) => l.variantSku) }, isActive: true },
    select: { id: true, sku: true },
  });
  const bySku = new Map(variants.map((v) => [v.sku, v.id]));

  const cart = await db.cart.upsert({
    where: { profileId: user.id },
    create: { profileId: user.id },
    update: {},
  });

  let merged = 0;
  for (const line of guestLines) {
    const variantId = bySku.get(line.variantSku);
    if (!variantId) continue;
    const existing = await db.cartItem.findUnique({
      where: { cartId_variantId: { cartId: cart.id, variantId } },
    });
    if (existing) {
      await db.cartItem.update({
        where: { id: existing.id },
        data: { quantity: Math.min(50, existing.quantity + line.quantity) },
      });
    } else {
      await db.cartItem.create({ data: { cartId: cart.id, variantId, quantity: line.quantity } });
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

  const cart = await db.cart.findUnique({
    where: { profileId: user.id },
    include: { items: { include: { variant: { select: { sku: true, stock: true } } } } },
  });
  if (!cart) return { ok: true, lines: [] };

  return {
    ok: true,
    lines: cart.items
      .filter((item) => item.variant.stock > 0)
      .map((item) => ({ variantSku: item.variant.sku, quantity: Math.min(item.quantity, item.variant.stock) })),
  };
}
