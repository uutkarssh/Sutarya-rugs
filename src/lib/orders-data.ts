import "server-only";

import { Query } from "node-appwrite";

import { findRow, getRow, listRows, T } from "@/lib/appwrite/tables";
import {
  mapOrder,
  mapOrderEvent,
  mapOrderItem,
  mapPayment,
  type Order,
  type OrderEvent,
  type OrderItem,
  type Payment,
} from "@/lib/appwrite/models";

/**
 * Order data access with relations (Appwrite port of Prisma's nested
 * includes). One fixed set of batched queries per order list.
 */

export type OrderWithRelations = { order: Order; items: OrderItem[]; events: OrderEvent[]; payments: Payment[] };

async function attachRelations(orders: Order[]): Promise<OrderWithRelations[]> {
  if (orders.length === 0) return [];
  const ids = orders.map((o) => o.id);
  const [itemRows, eventRows, paymentRows] = await Promise.all([
    listRows(T.orderItems, [Query.equal("orderId", ids)]),
    listRows(T.orderEvents, [Query.equal("orderId", ids), Query.orderAsc("$createdAt")]),
    listRows(T.payments, [Query.equal("orderId", ids)]),
  ]);
  const items = itemRows.map(mapOrderItem);
  const events = eventRows.map(mapOrderEvent);
  const payments = paymentRows.map(mapPayment);

  return orders.map((order) => ({
    order,
    items: items.filter((i) => i.orderId === order.id),
    events: events.filter((e) => e.orderId === order.id),
    payments: payments.filter((p) => p.orderId === order.id),
  }));
}

export async function getOrderById(orderId: string): Promise<OrderWithRelations | null> {
  const raw = await getRow(T.orders, orderId);
  if (!raw) return null;
  const [withRelations] = await attachRelations([mapOrder(raw)]);
  return withRelations ?? null;
}

export async function getOrderByNumber(orderNumber: string): Promise<OrderWithRelations | null> {
  const raw = await findRow(T.orders, [Query.equal("orderNumber", orderNumber)]);
  if (!raw) return null;
  const [withRelations] = await attachRelations([mapOrder(raw)]);
  return withRelations ?? null;
}

export async function getOrdersForProfile(profileId: string): Promise<OrderWithRelations[]> {
  const rows = await listRows(T.orders, [Query.equal("profileId", profileId), Query.orderDesc("$createdAt")]);
  return attachRelations(rows.map(mapOrder));
}

/** Orders for an email (guest checkout history lookup). */
export async function getOrdersForEmail(email: string): Promise<OrderWithRelations[]> {
  const rows = await listRows(T.orders, [Query.equal("email", email.toLowerCase()), Query.orderDesc("$createdAt")]);
  return attachRelations(rows.map(mapOrder));
}
