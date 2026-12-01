import "server-only";

import { getResendConfig } from "@/lib/env";
import { formatPaise } from "@/lib/money";

/**
 * Order notifications (spec Section K.8 + Fix request 2 Sections 2–3): a
 * SINGLE function so email can be swapped or disabled. Behind the optional
 * Resend env vars — when absent, the notification is logged (visible in
 * server logs) and nothing is sent.
 *
 * Emails fire ONLY after a payment is verified (see lib/payments.ts) — never
 * for abandoned checkouts.
 */

export type OrderNotification = {
  orderNumber: string;
  email: string;
  totalPaise: number;
  itemCount: number;
  paymentMethod: "UPI" | "COD";
  status: string;
  /** Amount actually received online (full total for UPI, the advance for COD). */
  paidNowPaise?: number;
  /** COD balance the courier collects on delivery. */
  balanceDuePaise?: number;
};

function renderText(n: OrderNotification): string {
  const lines = [
    `Thank you for your order from Sutarya Rugs!`,
    ``,
    `Order number: ${n.orderNumber}`,
    `Status: ${n.status}`,
    `Payment: ${n.paymentMethod === "COD" ? "Cash on Delivery (advance paid online)" : "UPI (online payment)"}`,
    `Total: ${formatPaise(n.totalPaise)}`,
  ];
  if (n.paymentMethod === "COD" && n.paidNowPaise != null && n.balanceDuePaise != null && n.balanceDuePaise > 0) {
    lines.push(
      `Paid now (advance): ${formatPaise(n.paidNowPaise)}`,
      `Pay on delivery: ${formatPaise(n.balanceDuePaise)}`,
    );
  }
  lines.push(
    ``,
    `Track your order any time: /track-order`,
    ``,
    `— Sutarya Rugs, Bhadohi`,
  );
  return lines.join("\n");
}

/** The single notification entry point. Never throws. */
export async function notifyOrder(notification: OrderNotification): Promise<void> {
  const config = getResendConfig();
  if (!config) {
    console.info(`[notifyOrder] email disabled (RESEND_API_KEY not set). Order ${notification.orderNumber}, total ${notification.totalPaise}p.`);
    return;
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.from,
        to: notification.email,
        subject: `Sutarya Rugs — order ${notification.orderNumber} confirmed`,
        text: renderText(notification),
      }),
    });
    if (!response.ok) {
      console.error(`[notifyOrder] Resend responded ${response.status} for order ${notification.orderNumber}`);
    }
  } catch (e) {
    console.error(`[notifyOrder] failed for ${notification.orderNumber}:`, e instanceof Error ? e.message : "unknown");
  }
}

/** Admin notification of a PAID order (same single swap point). */
export async function notifyAdminOfOrder(notification: OrderNotification, adminEmail: string): Promise<void> {
  const config = getResendConfig();
  if (!config) {
    console.info(`[notifyOrder] admin email disabled. Paid order ${notification.orderNumber} (${formatPaise(notification.totalPaise)}).`);
    return;
  }
  try {
    const split =
      notification.paymentMethod === "COD" && notification.balanceDuePaise != null && notification.balanceDuePaise > 0
        ? ` — advance ${formatPaise(notification.paidNowPaise ?? 0)} received, ${formatPaise(notification.balanceDuePaise)} to collect on delivery`
        : "";
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: config.from,
        to: adminEmail,
        subject: `New paid order ${notification.orderNumber}`,
        text: `New PAID order ${notification.orderNumber}: ${notification.itemCount} item(s), total ${formatPaise(notification.totalPaise)}, ${notification.paymentMethod}${split}.`,
      }),
    });
  } catch (e) {
    console.error("[notifyOrder] admin email failed:", e instanceof Error ? e.message : "unknown");
  }
}
