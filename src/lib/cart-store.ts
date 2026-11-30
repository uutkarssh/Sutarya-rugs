/**
 * Guest cart store (client-side, localStorage-backed).
 *
 * The cart line references a product slug + variant SKU + quantity. Prices are
 * NEVER trusted from here at checkout — the server recomputes everything from
 * the database (spec Section K.1). This store only drives the UI.
 *
 * Logged-in users get the same guest cart locally; it is merged into the
 * server Cart on login (Phase 5).
 */

export type CartLine = {
  productSlug: string;
  productName: string;
  variantSku: string;
  variantLabel: string;
  imageUrl: string | null;
  /** Display price in paise at the time of adding (server re-verifies). */
  pricePaise: number;
  quantity: number;
};

const STORAGE_KEY = "sutarya-cart-v1";
const CART_EVENT = "sutarya-cart-changed";

function isCartLine(value: unknown): value is CartLine {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.productSlug === "string" &&
    typeof v.productName === "string" &&
    typeof v.variantSku === "string" &&
    typeof v.variantLabel === "string" &&
    (v.imageUrl === null || typeof v.imageUrl === "string") &&
    typeof v.pricePaise === "number" &&
    typeof v.quantity === "number" &&
    Number.isInteger(v.quantity) &&
    v.quantity > 0
  );
}

export function readCart(): CartLine[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isCartLine);
  } catch {
    return [];
  }
}

function writeCart(lines: CartLine[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  window.dispatchEvent(new CustomEvent<CartLine[]>(CART_EVENT, { detail: lines }));
}

export function addToCart(line: Omit<CartLine, "quantity">, quantity: number): CartLine[] {
  const lines = readCart();
  const existing = lines.find((l) => l.variantSku === line.variantSku);
  if (existing) {
    existing.quantity += quantity;
    writeCart(lines);
    return lines;
  }
  writeCart([...lines, { ...line, quantity }]);
  return readCart();
}

export function setQuantity(variantSku: string, quantity: number): CartLine[] {
  let lines = readCart();
  if (quantity <= 0) {
    lines = lines.filter((l) => l.variantSku !== variantSku);
  } else {
    lines = lines.map((l) => (l.variantSku === variantSku ? { ...l, quantity } : l));
  }
  writeCart(lines);
  return lines;
}

export function removeFromCart(variantSku: string): CartLine[] {
  const lines = readCart().filter((l) => l.variantSku !== variantSku);
  writeCart(lines);
  return lines;
}

export function clearCart(): void {
  writeCart([]);
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.quantity, 0);
}

export function cartSubtotalPaise(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + l.pricePaise * l.quantity, 0);
}

export const CART_CHANGED_EVENT = CART_EVENT;
