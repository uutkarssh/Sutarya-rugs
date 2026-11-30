"use client";

import * as React from "react";

import {
  addToCart,
  cartCount,
  CART_CHANGED_EVENT,
  readCart,
  removeFromCart,
  setQuantity,
  type CartLine,
} from "@/lib/cart-store";

const CART_STORAGE_KEY = "sutarya-cart-v1";

function subscribeToCart(onChange: () => void) {
  window.addEventListener(CART_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CART_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/**
 * Guest cart hook — localStorage-backed via useSyncExternalStore, so every
 * mounted consumer (header bag pill, bottom nav, cart page) stays in sync
 * through the custom event. Server snapshot is always the empty cart.
 */
export function useCart() {
  // Raw string snapshot keeps referential equality cheap between renders.
  const raw = React.useSyncExternalStore(
    subscribeToCart,
    () => window.localStorage.getItem(CART_STORAGE_KEY) ?? "",
    () => "",
  );

  const lines = React.useMemo<CartLine[]>(() => {
    if (raw === "") return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((v): v is CartLine =>
            typeof v === "object" &&
            v !== null &&
            typeof (v as CartLine).variantSku === "string" &&
            typeof (v as CartLine).quantity === "number",
          )
        : [];
    } catch {
      return [];
    }
  }, [raw]);

  return {
    lines,
    count: cartCount(lines),
    hydrated: raw !== "",
    add: addToCart,
    setQuantity,
    remove: removeFromCart,
    read: readCart,
  };
}
