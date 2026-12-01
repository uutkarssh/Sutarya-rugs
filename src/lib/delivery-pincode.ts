/**
 * Delivery pincode — asked ONCE, remembered everywhere (Fix request 2 §4).
 *
 * Guests: localStorage ("sr_pincode"). Signed-in users: the profile row's
 * defaultPincode (synced fire-and-forget by the server action) with
 * localStorage as an offline fallback. The address book's default address
 * takes precedence for logged-in checkout prefill.
 */

export const PINCODE_STORAGE_KEY = "sr_pincode";
export const GUEST_ADDRESS_STORAGE_KEY = "sr_guest_address";

import * as React from "react";

export type GuestAddress = {
  name: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  country?: string;
  email?: string;
};

export function readStoredPincode(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(PINCODE_STORAGE_KEY);
    return /^[1-9]\d{5}$/.test(value ?? "") ? value : null;
  } catch {
    return null;
  }
}

export function storePincode(pincode: string): void {
  if (typeof window === "undefined") return;
  if (!/^[1-9]\d{5}$/.test(pincode)) return;
  try {
    window.localStorage.setItem(PINCODE_STORAGE_KEY, pincode);
  } catch {
    /* storage unavailable — non-fatal */
  }
}

export function readGuestAddress(): GuestAddress | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(GUEST_ADDRESS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GuestAddress;
    if (typeof parsed !== "object" || parsed === null) return null;
    if (typeof parsed.name !== "string" || typeof parsed.pincode !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearGuestAddress(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(GUEST_ADDRESS_STORAGE_KEY);
  } catch {
    /* non-fatal */
  }
}

// ---------------------------------------------------------------------------
// Cross-component pincode sync (useSyncExternalStore — hydration-safe, no
// setState-in-effect)
// ---------------------------------------------------------------------------

const PINCODE_EVENT = "sr-pincode-changed";

function subscribeToPincode(callback: () => void): () => void {
  window.addEventListener(PINCODE_EVENT, callback);
  // Sync across tabs of the same browser.
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(PINCODE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

/** The remembered delivery pincode as a reactive value (null on the server
 *  and before first paint; SSR-safe). */
export function useRememberedPincode(): string | null {
  return React.useSyncExternalStore(
    subscribeToPincode,
    () => readStoredPincode(),
    () => null,
  );
}

export function rememberPincode(pincode: string, signedIn: boolean): void {
  storePincode(pincode);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(PINCODE_EVENT));
  }
  if (signedIn) {
    void fetch("/api/account/pincode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pincode }),
    }).catch(() => {
      /* offline — localStorage copy still works */
    });
  }
}
