import "server-only";

import { z } from "zod";
import { Query } from "node-appwrite";

import { findRow, listRows, T } from "@/lib/appwrite/tables";
import { mapOrder, mapOrderEvent, mapOrderItem } from "@/lib/appwrite/models";

/**
 * Order tracking (spec Section I + K.7): the order number ALONE is never
 * enough — the email or phone used at checkout must also match. Public
 * (no account needed), rate limited at the route.
 */

const trackSchema = z
  .object({
    orderNumber: z.string().trim().regex(/^SR-\d{4}-\d{6}$/, "Enter a valid order number like SR-2026-000123"),
    contact: z.string().trim().min(4, "Enter the email or phone used at checkout").max(120),
  })
  .strict();

export type TrackedOrder = {
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: "RAZORPAY" | "COD";
  placedAt: string;
  courierName: string | null;
  trackingNumber: string | null;
  items: { productName: string; variantLabel: string; quantity: number }[];
  timeline: { status: string; note: string | null; at: string }[];
};

export async function trackOrder(
  payload: unknown,
): Promise<{ ok: true; order: TrackedOrder } | { ok: false; error: string }> {
  const parsed = trackSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }
  const { orderNumber, contact } = parsed.data;

  const raw = await findRow(T.orders, [Query.equal("orderNumber", orderNumber)]);
  if (!raw) {
    // Do not reveal whether the order exists.
    return { ok: false, error: "No order found for that number and contact." };
  }
  const order = mapOrder(raw);

  // The contact must match the order's email or phone (last 10 digits).
  const contactDigits = contact.replace(/\D/g, "").slice(-10);
  const emailMatch = contact.toLowerCase() === order.email.toLowerCase();
  const phoneMatch = contactDigits.length === 10 && order.phone.replace(/\D/g, "").endsWith(contactDigits);
  if (!emailMatch && !phoneMatch) {
    return { ok: false, error: "No order found for that number and contact." };
  }

  const [itemRows, eventRows] = await Promise.all([
    listRows(T.orderItems, [Query.equal("orderId", order.id)]),
    listRows(T.orderEvents, [Query.equal("orderId", order.id), Query.orderAsc("$createdAt")]),
  ]);

  return {
    ok: true,
    order: {
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      placedAt: order.createdAt.toISOString(),
      courierName: order.courierName,
      trackingNumber: order.trackingNumber,
      items: itemRows.map(mapOrderItem).map((i) => ({ productName: i.productName, variantLabel: i.variantLabel, quantity: i.quantity })),
      timeline: eventRows.map(mapOrderEvent).map((e) => ({ status: e.status, note: e.note, at: e.createdAt.toISOString() })),
    },
  };
}
