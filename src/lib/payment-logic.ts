/**
 * PURE payment confirmation logic (Fix request 2, Sections 2–3) — no I/O.
 *
 * The server-side confirmFamPayment() runs every webhook / return / verify
 * through this decision function. Keeping it pure makes idempotency, amount
 * matching and the COD-advance split unit-testable without a gateway.
 */

import type { OrderStatus, PaymentStatus } from "@/lib/orders-status";

export type ConfirmDecision =
  | { action: "already_paid"; message: string }
  | { action: "reject_cancelled"; message: string }
  | { action: "amount_mismatch"; message: string }
  | { action: "confirm_full"; message: string } // UPI: full total received
  | { action: "confirm_advance"; message: string } // COD: advance received
  | { action: "not_pending"; message: string };

export type ConfirmInput = {
  orderStatus: OrderStatus;
  orderPaymentStatus: PaymentStatus;
  /** What THIS payment session asked the gateway for (paise) — either the
   *  full total (UPI) or the COD advance. */
  paymentAmountPaise: number;
  /** What the gateway actually settled (paise, server-verified). */
  settledPaise: number;
  paymentMethod: "UPI" | "COD";
};

/** Compares the gateway-settled amount against the amount this session
 *  requested. Anything else is refused — the customer is never marked paid on
 *  a partial or overpaid transfer. */
export function decidePaymentConfirmation(input: ConfirmInput): ConfirmDecision {
  // IDEMPOTENCY: already verified through any path (webhook/verify/return).
  if (input.orderPaymentStatus === "PAID" || input.orderPaymentStatus === "PARTIALLY_PAID") {
    return { action: "already_paid", message: "This order's payment is already verified." };
  }
  if (input.orderStatus === "CANCELLED") {
    return { action: "reject_cancelled", message: "This order was cancelled." };
  }
  if (input.orderStatus !== "PENDING_PAYMENT" || input.orderPaymentStatus !== "PENDING") {
    // CONFIRMED+ with PENDING payment = legacy COD order; nothing to confirm.
    return { action: "not_pending", message: "This order does not await an online payment." };
  }

  if (input.settledPaise !== input.paymentAmountPaise) {
    return {
      action: "amount_mismatch",
      message: "The paid amount does not match the amount requested for this payment.",
    };
  }

  return input.paymentMethod === "COD"
    ? { action: "confirm_advance", message: "COD advance verified." }
    : { action: "confirm_full", message: "Full online payment verified." };
}
