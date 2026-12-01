"use client";

import * as React from "react";
import { toast } from "sonner";

import { getServerCart, mergeGuestCart } from "@/actions/storefront/cart";
import { CART_CHANGED_EVENT, cartWasEmptied, readCart, restoreCart } from "@/lib/cart-store";

/**
 * Keeps the signed-in user's cart flowing between the browser and the server:
 *
 *   local cart (source of truth for the UI)  ──mirror──▶  server cart
 *   server cart  ──restore──▶  local cart (only when local is empty and the
 *                               shopper has NOT deliberately emptied it)
 *
 * The local cart is NEVER cleared by syncing (the old clear-after-merge flow
 * made items vanish seconds after adding them while signed in). Instead:
 *   - Lines present  → pushed to the server with REPLACE semantics.
 *   - Empty + emptied marker → the empty cart is pushed, clearing the mirror.
 *   - Empty + no marker (new device / cleared browser data) → the server cart
 *     is restored into the browser, so the bag follows the account.
 *
 * Session state is probed from /api/auth/session-status so that storefront
 * pages themselves stay statically cached (ISR).
 */
export function CartSync() {
  const [syncedKey, setSyncedKey] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;

    const linesKey = (lines: { variantSku: string; quantity: number }[]) =>
      lines.map((l) => `${l.variantSku}:${l.quantity}`).join("|");

    const sync = async () => {
      try {
        const res = await fetch("/api/auth/session-status", { cache: "no-store" });
        const json: { signedIn?: boolean } = await res.json().catch(() => ({}));
        if (cancelled || !json.signedIn) return;

        const lines = readCart();

        if (lines.length === 0) {
          if (cartWasEmptied()) {
            // Deliberately emptied here → clear the server mirror too.
            await mergeGuestCart([]);
            setSyncedKey("");
            return;
          }
          // Fresh device (or cleared storage) with a session → restore the
          // account's saved cart into the browser (full display lines).
          const server = await getServerCart();
          if (cancelled || !server.ok || server.lines.length === 0) return;
          restoreCart(server.lines);
          setSyncedKey(linesKey(server.lines));
          toast.success("Bag restored", {
            description: `${server.lines.reduce((sum, l) => sum + l.quantity, 0)} item(s) from your account.`,
          });
          return;
        }

        // Non-empty local cart → mirror to the server.
        const key = linesKey(lines);
        if (key === syncedKey) return;
        const payload = lines.map((l) => ({ variantSku: l.variantSku, quantity: l.quantity }));
        const result = await mergeGuestCart(payload);
        if (!cancelled && result.ok) setSyncedKey(key);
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
  }, [syncedKey]);

  return null;
}
