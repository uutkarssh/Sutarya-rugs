"use client";

import * as React from "react";

import { mergeGuestCart } from "@/actions/storefront/cart";
import { CART_CHANGED_EVENT, clearCart, readCart } from "@/lib/cart-store";

/**
 * Keeps the cart flowing into the user's server cart:
 * 1. If the browser holds (guest) cart lines AND the visitor is signed in,
 *    the lines are merged into the server cart and the local copy cleared.
 * 2. While mounted, new lines added after signing in are merged too.
 *
 * Session state is probed from /api/auth/session-status so that storefront
 * pages themselves stay statically cached (ISR).
 */
export function CartSync() {
  const [mergedKey, setMergedKey] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;

    const sync = async () => {
      const lines = readCart().map((l) => ({ variantSku: l.variantSku, quantity: l.quantity }));
      if (lines.length === 0) return;
      const key = lines.map((l) => `${l.variantSku}:${l.quantity}`).join("|");
      if (key === mergedKey) return;

      try {
        const res = await fetch("/api/auth/session-status", { cache: "no-store" });
        const json: { signedIn?: boolean } = await res.json().catch(() => ({}));
        if (cancelled || !json.signedIn) return;

        const result = await mergeGuestCart(lines);
        if (!cancelled && result.ok) {
          setMergedKey(key);
          if (result.merged > 0) clearCart();
        }
      } catch {
        // Offline or session endpoint unavailable — retry on next change.
      }
    };

    void sync();
    window.addEventListener(CART_CHANGED_EVENT, sync);
    return () => {
      cancelled = true;
      window.removeEventListener(CART_CHANGED_EVENT, sync);
    };
  }, [mergedKey]);

  return null;
}
