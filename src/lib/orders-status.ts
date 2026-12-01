/**
 * Allowed order status transitions (spec Section J: e.g. DELIVERED cannot go
 * back to PROCESSING). Single map used by admin actions and the webhook.
 */

export const ORDER_STATUSES = [
  "PENDING_PAYMENT",
  "CONFIRMED",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "RETURN_REQUESTED",
  "RETURNED",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Pending payment",
  CONFIRMED: "Confirmed",
  PROCESSING: "Processing",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURN_REQUESTED: "Return requested",
  RETURNED: "Returned",
};

export type PaymentStatus = "PENDING" | "PAID" | "PARTIALLY_PAID" | "FAILED" | "REFUNDED";

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  PENDING: "Pending",
  PAID: "Paid",
  PARTIALLY_PAID: "Partially paid",
  FAILED: "Failed",
  REFUNDED: "Refunded",
};

/**
 * Allowed PAYMENT status transitions (Fix request 2, Sections 2–3).
 * PENDING may become PAID (full online payment) or PARTIALLY_PAID (COD
 * advance verified); PARTIALLY_PAID becomes PAID when the COD balance is
 * collected on delivery, or REFUNDED when the advance is refunded. PAID may
 * become REFUNDED. FAILED/REFUNDED are terminal.
 */
const PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  PENDING: ["PAID", "PARTIALLY_PAID", "FAILED"],
  PARTIALLY_PAID: ["PAID", "REFUNDED"],
  PAID: ["REFUNDED"],
  FAILED: [],
  REFUNDED: [],
};

export function canPaymentTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  return PAYMENT_TRANSITIONS[from].includes(to);
}

// ---------------------------------------------------------------------------
// Merchant visibility (Fix request 2, Section 2)
// ---------------------------------------------------------------------------

export type OrderLike = {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
};

/**
 * A REAL order — one that may appear in the admin orders list, dashboard
 * counts, revenue, notifications and customer order counts. True only when
 * the payment has been verified (online payment successful, or a COD order
 * confirmed — historically immediately, now after its advance) or the order
 * reached a post-payment state. PENDING_PAYMENT orders and checkouts
 * cancelled without any payment are NOT real orders: they are abandoned
 * checkouts, visible only in the dedicated read-only view.
 */
export function isMerchantOrder(order: OrderLike): boolean {
  if (order.status === "PENDING_PAYMENT") return false;
  // Cancelled without a verified payment → abandoned, never a real order.
  if (order.status === "CANCELLED" && (order.paymentStatus === "PENDING" || order.paymentStatus === "FAILED")) {
    return false;
  }
  return true;
}

/** The complement: an unpaid, abandoned or failed checkout. */
export function isAbandonedCheckout(order: OrderLike): boolean {
  return !isMerchantOrder(order);
}

// ---------------------------------------------------------------------------
// Stock reservation window (Fix request 2, Section 2)
// ---------------------------------------------------------------------------

/** Stock is held for an unpaid order for 15 minutes, then released. */
export const STOCK_RESERVATION_MS = 15 * 60 * 1000;

export type ReservationState = "NONE" | "ACTIVE" | "EXPIRED" | "RELEASED";

/**
 * PURE reservation state machine (unit-tested):
 *   NONE     — no reservation recorded (legacy orders / no reservation set)
 *   ACTIVE   — reservation held and still inside the 15-minute window
 *   EXPIRED  — window passed but stock not yet released (release due now)
 *   RELEASED — stock already returned; a retry must re-reserve
 */
export function reservationState(
  order: { status: OrderStatus; reservationExpiresAt: Date | null; stockReleasedAt: Date | null },
  now: Date = new Date(),
): ReservationState {
  if (order.status !== "PENDING_PAYMENT") return "NONE";
  if (order.stockReleasedAt !== null) return "RELEASED";
  if (order.reservationExpiresAt === null) return "NONE";
  return order.reservationExpiresAt.getTime() <= now.getTime() ? "EXPIRED" : "ACTIVE";
}

/** When a (re-)reservation should expire. */
export function reservationExpiry(from: Date = new Date()): Date {
  return new Date(from.getTime() + STOCK_RESERVATION_MS);
}

/**
 * Terminal states have no outgoing transitions except the return flow.
 * PENDING_PAYMENT may only move to CONFIRMED (paid) or CANCELLED
 * (failed/expired payment) — it can never skip to SHIPPED.
 */
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "RETURN_REQUESTED"],
  DELIVERED: ["RETURN_REQUESTED"],
  RETURN_REQUESTED: ["RETURNED", "DELIVERED"],
  CANCELLED: [],
  RETURNED: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Customer-facing timeline order (for tracking page). */
export const TRACKING_TIMELINE: OrderStatus[] = [
  "CONFIRMED",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
];

/**
 * Whether cancelling in `from` should restore stock (spec Section K.3).
 * Only un-fulfilled orders still hold reserved stock; SHIPPED+ means the
 * goods have left and stock was consumed. PENDING_PAYMENT holds a
 * reservation — releasing it on cancel restores stock.
 */
export function shouldRestoreStock(from: OrderStatus): boolean {
  return from === "PENDING_PAYMENT" || from === "CONFIRMED" || from === "PROCESSING";
}

/** True when the order's stock reservation has already been given back
 *  (released on expiry or cancellation) — a retry must reserve again. */
export function stockAlreadyReleased(order: { stockReleasedAt: Date | null }): boolean {
  return order.stockReleasedAt !== null;
}

/**
 * Stock decrement verification (Appwrite port, spec Section K.1).
 *
 * Appwrite's atomic Operator.decrement(qty, min=0) applies the decrement
 * only when the result stays >= 0 — otherwise it silently leaves the value
 * unchanged. The checkout stages the decrement in a transaction (any
 * concurrent write makes the commit fail with 409), reads the base value
 * before committing, and re-reads after commit. This classifier then says
 * deterministically what happened:
 *   - "APPLIED"  : after === base - qty  → the buyer owns the stock change
 *   - "SKIPPED"  : after === base       → raced on stock; nothing changed
 *   - "ANOMALY"  : anything else        → treat as a conflict (reject)
 */
export function stockChangeOutcome(base: number, after: number, quantity: number): "APPLIED" | "SKIPPED" | "ANOMALY" {
  if (after === base - quantity) return "APPLIED";
  if (after === base) return "SKIPPED";
  return "ANOMALY";
}
