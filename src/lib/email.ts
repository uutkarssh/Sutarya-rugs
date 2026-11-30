import "server-only";

import { getResendConfig } from "@/lib/env";

/**
 * Order notifications (spec Section K.8): a SINGLE function so email can be
 * swapped or disabled. Behind the optional Resend env vars — when absent,
 * the notification is logged (visible in server logs) and nothing is sent.
 */

export type OrderNotification = {
  orderNumber: string;
  email: string;
  totalPaise: number;
  itemCount: number;
  paymentMethod: "RAZORPAY" | "COD";
  status: string;
};

function renderText(n: OrderNotification): string {
  return [
    `Thank you for your order from Sutarya Rugs!`,
    ``,
    `Order number: ${n.orderNumber}`,
    `Status: ${n.status}`,
    `Payment: ${n.paymentMethod === "COD" ? "Cash on Delivery" : "Online (Razorpay)"}`,
    `Items: ${n.itemCount}`,
    `Total: ₹${(n.totalPaise / 100).toLocaleString("en-IN")}`,
    ``,
    `Track your order any time: /track-order`,
    ``,
    `— Sutarya Rugs, Bhadohi`,
  ].join("\n");
}

/** The single notification entry point. Never throws. */
export async function notifyOrder(notification: OrderNotification): Promise<void> {
  const config = getResendConfig();
  if (!config) {
    console.info(`[notifyOrder] email disabled (RESEND_API_KEY not set). Order ${notification.orderNumber} for ${notification.email}, total ${notification.totalPaise}p.`);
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

/** Admin notification of a new order (same single swap point). */
export async function notifyAdminOfOrder(notification: OrderNotification, adminEmail: string): Promise<void> {
  const config = getResendConfig();
  if (!config) {
    console.info(`[notifyOrder] admin email disabled. New order ${notification.orderNumber} (₹${notification.totalPaise / 100}).`);
    return;
  }
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: config.from,
        to: adminEmail,
        subject: `New order ${notification.orderNumber}`,
        text: `New order ${notification.orderNumber}: ${notification.itemCount} item(s), total ₹${(notification.totalPaise / 100).toLocaleString("en-IN")}, ${notification.paymentMethod}.`,
      }),
    });
  } catch (e) {
    console.error("[notifyOrder] admin email failed:", e instanceof Error ? e.message : "unknown");
  }
}
