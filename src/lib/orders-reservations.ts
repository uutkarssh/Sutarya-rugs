import "server-only";

import { Operator, Query } from "node-appwrite";

import { findRow, getRow, listRows, runTransaction, updateRow, T } from "@/lib/appwrite/tables";
import { mapOrder, mapOrderItem, type Order, type OrderItem } from "@/lib/appwrite/models";
import { reservationExpiry, reservationState } from "@/lib/orders-status";

/**
 * Stock reservations for unpaid orders (Fix request 2, Section 2).
 *
 * Stock is decremented the moment an order is created (the reservation) and
 * held for 15 minutes. If the payment is not verified in that window the
 * stock is returned — automatically, through TWO mechanisms that work on
 * Vercel serverless:
 *
 *   1. LAZY EXPIRY — every read path that lists orders (admin dashboard,
 *      orders list, abandoned view, the customer's order page and the retry
 *      endpoint) first calls releaseExpiredReservations(). Costs one query.
 *   2. SCHEDULED CLEANUP — /api/cron/expire-reservations (Vercel cron,
 *      vercel.json) sweeps whatever no read path touched.
 *
 * Release is exactly-once: the order row's stockReleasedAt flag is flipped
 * inside the same optimistic transaction that returns the stock, so two
 * racing releases cannot double-return (the second commit 409s).
 */

export type ReleaseResult = { orderId: string; orderNumber: string; released: boolean; reason?: string };

async function itemsForOrder(orderId: string): Promise<OrderItem[]> {
  const rows = await listRows(T.orderItems, [Query.equal("orderId", orderId)]);
  return rows.map(mapOrderItem);
}

/**
 * Releases the stock held by ONE order (if still held). Idempotent and
 * race-safe via the optimistic transaction on the order row.
 */
export async function releaseOrderStock(order: Order, note = "Stock reservation expired (payment not completed in time)"): Promise<ReleaseResult> {
  const state = reservationState(order);
  if (state !== "EXPIRED") {
    return { orderId: order.id, orderNumber: order.orderNumber, released: false, reason: state };
  }

  const items = await itemsForOrder(order.id);
  try {
    await runTransaction(async (tx) => {
      // Re-read INSIDE the transaction: if another path already released
      // (stockReleasedAt set), the staged updates below still commit — so
      // check and bail before staging anything.
      const fresh = await getRow(T.orders, order.id);
      if (!fresh || fresh.stockReleasedAt) return;
      if (fresh.status !== "PENDING_PAYMENT") return;
      for (const item of items) {
        if (item.variantId) {
          await tx.update(T.productVariants, item.variantId, { stock: Operator.increment(item.quantity) });
        }
      }
      await tx.update(T.orders, order.id, { stockReleasedAt: new Date().toISOString() });
      await tx.create(T.orderEvents, crypto.randomUUID().replace(/-/g, ""), {
        orderId: order.id,
        status: "PENDING_PAYMENT",
        note,
        createdByAdminId: null,
      });
    });
    return { orderId: order.id, orderNumber: order.orderNumber, released: true };
  } catch {
    // Optimistic-concurrency conflict = another release won the race. Safe.
    return { orderId: order.id, orderNumber: order.orderNumber, released: false, reason: "conflict" };
  }
}

/**
 * Lazy + scheduled sweep: finds PENDING_PAYMENT orders whose reservation
 * window has passed and releases their stock. Bounded per run.
 */
export async function releaseExpiredReservations(): Promise<ReleaseResult[]> {
  const rows = await listRows(T.orders, [
    Query.equal("status", "PENDING_PAYMENT"),
    Query.isNotNull("reservationExpiresAt"),
    Query.lessThan("reservationExpiresAt", new Date().toISOString()),
    Query.limit(50),
  ]);
  const results: ReleaseResult[] = [];
  for (const row of rows) {
    const order = mapOrder(row);
    if (order.stockReleasedAt !== null) continue;
    results.push(await releaseOrderStock(order));
  }
  return results;
}

export type ReserveResult = { ok: true } | { ok: false; error: string };

/**
 * Re-reserves stock for an unpaid order whose reservation was released
 * (payment retry after 15 minutes). Availability is re-checked and the
 * decrement verified — the same never-oversell guarantee as checkout.
 */
export async function reserveStockForRetry(order: Order): Promise<ReserveResult> {
  if (order.status !== "PENDING_PAYMENT") return { ok: false, error: "This order is not awaiting payment." };
  if (order.stockReleasedAt === null) return { ok: true }; // reservation still held

  const items = await itemsForOrder(order.id);
  const variantRows = await Promise.all(
    items.filter((i) => i.variantId).map((i) => getRow(T.productVariants, i.variantId as string)),
  );
  // Availability check first — a clear message beats a 409.
  for (const [i, item] of items.entries()) {
    const row = variantRows[i];
    const available = (row?.stock as number) ?? 0;
    if (!row || available < item.quantity) {
      return {
        ok: false,
        error: `Sorry — ${item.productName} (${item.variantLabel}) went out of stock while your payment was pending. Please contact us and we will help.`,
      };
    }
  }

  // Atomic decrement (floor-guarded at 0) + deterministic verification,
  // mirroring checkout Phase B.
  const baseStocks = new Map<string, number>();
  try {
    await runTransaction(async (tx) => {
      for (const item of items) {
        if (item.variantId) {
          await tx.update(T.productVariants, item.variantId, { stock: Operator.decrement(item.quantity, 0) });
        }
      }
      for (const item of items) {
        if (item.variantId) {
          const row = await getRow(T.productVariants, item.variantId);
          baseStocks.set(item.variantId, (row?.stock as number) ?? 0);
        }
      }
    });
  } catch {
    return { ok: false, error: "Someone just bought one of these pieces — please try again." };
  }

  const afterRows = await Promise.all(items.map((i) => (i.variantId ? getRow(T.productVariants, i.variantId) : null)));
  const applied: { variantId: string; quantity: number }[] = [];
  let skipped = false;
  for (const [i, item] of items.entries()) {
    if (!item.variantId) continue;
    const before = baseStocks.get(item.variantId) ?? 0;
    const after = (afterRows[i]?.stock as number) ?? 0;
    if (after === before - item.quantity) {
      applied.push({ variantId: item.variantId, quantity: item.quantity });
    } else {
      skipped = true;
    }
  }
  if (skipped) {
    // Compensate what applied.
    await Promise.all(
      applied.map((a) => updateRow(T.productVariants, a.variantId, { stock: Operator.increment(a.quantity) }).catch(() => {})),
    );
    return { ok: false, error: "Someone just bought one of these pieces — please try again." };
  }

  await updateRow(T.orders, order.id, {
    stockReleasedAt: null,
    reservationExpiresAt: reservationExpiry().toISOString(),
  });
  return { ok: true };
}

/** Refresh the reservation window (a retry inside the 15-minute window). */
export async function extendReservation(order: Order): Promise<void> {
  if (order.status !== "PENDING_PAYMENT" || order.stockReleasedAt !== null) return;
  await updateRow(T.orders, order.id, { reservationExpiresAt: reservationExpiry().toISOString() }).catch(() => {});
}

/** Releases stock for ONE order by id (admin cancel path helper). */
export async function releaseOrderStockById(orderId: string): Promise<void> {
  const row = await findRow(T.orders, [Query.equal("$id", orderId)]);
  if (!row) return;
  await releaseOrderStock(mapOrder(row), "Stock released on cancellation");
}
