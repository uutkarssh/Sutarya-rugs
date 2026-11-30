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
 * goods have left and stock was consumed.
 */
export function shouldRestoreStock(from: OrderStatus): boolean {
  return from === "PENDING_PAYMENT" || from === "CONFIRMED" || from === "PROCESSING";
}
