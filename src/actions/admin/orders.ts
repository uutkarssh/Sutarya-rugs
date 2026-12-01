"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Operator, Query } from "node-appwrite";

import { requireAdmin } from "@/lib/auth/require-admin";
import { createRow, getRow, listRows, runTransaction, T, updateRow, ROW_ID_PATTERN } from "@/lib/appwrite/tables";
import { mapOrder, mapOrderItem, jsonText } from "@/lib/appwrite/models";
import { writeAudit } from "@/lib/audit";
import { canPaymentTransition, canTransition, shouldRestoreStock } from "@/lib/orders-status";
import type { ActionResult } from "@/actions/admin/products";

/**
 * Admin order actions (spec Section J). Every mutation checks requireAdmin(),
 * enforces allowed status transitions, restores stock on qualifying
 * cancellations (atomic increments), and writes the audit log.
 */

const statusSchema = z.object({
  orderId: z.string().regex(ROW_ID_PATTERN, "Invalid order id"),
  status: z.enum([
    "PENDING_PAYMENT", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED",
    "CANCELLED", "RETURN_REQUESTED", "RETURNED",
  ]),
  note: z.string().trim().max(300).optional().or(z.literal("")),
}).strict();

export async function updateOrderStatus(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();

  const parsed = statusSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const orderRow = await getRow(T.orders, parsed.data.orderId);
  if (!orderRow) return { ok: false, error: "Order not found." };
  const order = mapOrder(orderRow);
  const itemRows = await listRows(T.orderItems, [Query.equal("orderId", order.id)]);
  const items = itemRows.map(mapOrderItem);

  const to = parsed.data.status;
  if (!canTransition(order.status, to)) {
    return { ok: false, error: `Cannot move an order from ${order.status} to ${to}.` };
  }

  const restoreStock = to === "CANCELLED" && shouldRestoreStock(order.status);
  await runTransaction(async (tx) => {
    // Stock restore on cancellation of un-fulfilled orders (spec K.3 + Fix
    // request 2 §2: a PENDING_PAYMENT order's RESERVATION is returned too).
    if (restoreStock) {
      for (const item of items) {
        if (item.variantId) {
          await tx.update(T.productVariants, item.variantId, { stock: Operator.increment(item.quantity) });
        }
      }
      if (order.status === "PENDING_PAYMENT") {
        await tx.update(T.orders, order.id, { stockReleasedAt: new Date().toISOString() });
      }
    }

    await tx.update(T.orders, order.id, { status: to });
    await tx.create(T.orderEvents, crypto.randomUUID().replace(/-/g, ""), {
      orderId: order.id,
      status: to,
      note: parsed.data.note || null,
      createdByAdminId: admin.id,
    });
  });

  await writeAudit({
    actorProfileId: admin.id,
    action: "order.status",
    entityType: "Order",
    entityId: order.id,
    diff: { orderNumber: order.orderNumber, from: order.status, to, stockRestored: restoreStock },
  });

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${order.id}`);
  return { ok: true };
}

const trackingSchema = z.object({
  orderId: z.string().regex(ROW_ID_PATTERN, "Invalid order id"),
  courierName: z.string().trim().min(1, "Courier name required").max(80),
  trackingNumber: z.string().trim().min(3, "Tracking number required").max(80),
}).strict();

export async function setOrderTracking(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();

  const parsed = trackingSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const orderRow = await getRow(T.orders, parsed.data.orderId);
  if (!orderRow) return { ok: false, error: "Order not found." };
  const order = mapOrder(orderRow);

  await updateRow(T.orders, order.id, { courierName: parsed.data.courierName, trackingNumber: parsed.data.trackingNumber });
  await createRow(T.orderEvents, crypto.randomUUID().replace(/-/g, ""), {
    orderId: order.id,
    status: order.status,
    note: `Tracking set: ${parsed.data.courierName} ${parsed.data.trackingNumber}`,
    createdByAdminId: admin.id,
  });
  await writeAudit({
    actorProfileId: admin.id,
    action: "order.tracking",
    entityType: "Order",
    entityId: order.id,
    diff: { orderNumber: order.orderNumber, courier: parsed.data.courierName, tracking: parsed.data.trackingNumber },
  });

  revalidatePath(`/admin/orders/${order.id}`);
  return { ok: true };
}

const codPaidSchema = z.object({ orderId: z.string().regex(ROW_ID_PATTERN, "Invalid order id") }).strict();

/**
 * Mark a COD order's money as fully collected (Fix request 2 §3):
 *  - PARTIALLY_PAID (advance verified online) → the courier collected the
 *    BALANCE on delivery → paymentStatus becomes PAID.
 *  - Legacy PENDING COD orders (pre-advance flow) → paid in full at the door.
 * Payment-status transition rules are enforced and audited.
 */
export async function markCodPaid(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = codPaidSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Invalid input." };

  const orderRow = await getRow(T.orders, parsed.data.orderId);
  if (!orderRow) return { ok: false, error: "Order not found." };
  const order = mapOrder(orderRow);
  if (order.paymentMethod !== "COD") return { ok: false, error: "Not a COD order." };
  if (order.paymentStatus === "PAID") return { ok: false, error: "Already marked paid." };
  if (!canPaymentTransition(order.paymentStatus, "PAID")) {
    return { ok: false, error: `Cannot move payment from ${order.paymentStatus} to PAID.` };
  }

  const collectedBalance = order.paymentStatus === "PARTIALLY_PAID" ? (order.balanceDuePaise ?? 0) : order.totalPaise;

  await runTransaction(async (tx) => {
    await tx.update(T.orders, order.id, { paymentStatus: "PAID" });
    await tx.create(T.orderEvents, crypto.randomUUID().replace(/-/g, ""), {
      orderId: order.id,
      status: order.status,
      note:
        order.paymentStatus === "PARTIALLY_PAID"
          ? `COD balance collected on delivery (advance ${order.advancePaise ?? 0}p was paid online)`
          : "COD payment collected",
      createdByAdminId: admin.id,
    });
    await tx.create(T.payments, crypto.randomUUID().replace(/-/g, ""), {
      orderId: order.id,
      famOrderId: null,
      utr: null,
      senderName: null,
      amountPaise: collectedBalance,
      status: "CAPTURED",
      rawPayload: jsonText({
        source: "admin_cod_collected",
        method: "COD",
        kind: order.paymentStatus === "PARTIALLY_PAID" ? "balance_on_delivery" : "full_cod",
      }),
    });
  });
  await writeAudit({
    actorProfileId: admin.id,
    action: "order.cod_paid",
    entityType: "Order",
    entityId: order.id,
    diff: { orderNumber: order.orderNumber, amountPaise: collectedBalance, wasPartiallyPaid: order.paymentStatus === "PARTIALLY_PAID" },
  });

  revalidatePath(`/admin/orders/${order.id}`);
  return { ok: true };
}

const refundAdvanceSchema = z
  .object({
    orderId: z.string().regex(ROW_ID_PATTERN, "Invalid order id"),
    /** Reference for the money transfer (UPI transaction id) — optional. */
    refundReference: z.string().trim().max(120).optional().or(z.literal("")),
  })
  .strict();

/**
 * Refund a COD order's verified advance (Fix request 2 §3).
 *
 * FamGateway is NON-CUSTODIAL: the advance settled directly into the
 * merchant's own UPI account, so the money is returned by the MERCHANT from
 * their UPI app — there is no gateway refund API to call. This action
 * records the refund (payment row + order paymentStatus → REFUNDED, event,
 * audit log with the reference the admin supplies) after the admin has sent
 * it, and cancels the order so it never counts as revenue.
 */
export async function refundCodAdvance(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = refundAdvanceSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const orderRow = await getRow(T.orders, parsed.data.orderId);
  if (!orderRow) return { ok: false, error: "Order not found." };
  const order = mapOrder(orderRow);
  if (order.paymentMethod !== "COD") return { ok: false, error: "Not a COD order." };
  if (order.paymentStatus !== "PARTIALLY_PAID" && order.paymentStatus !== "PAID") {
    return { ok: false, error: "This order has no verified advance to refund." };
  }
  if (!canPaymentTransition(order.paymentStatus, "REFUNDED")) {
    return { ok: false, error: `Cannot refund from payment status ${order.paymentStatus}.` };
  }

  const items = (await listRows(T.orderItems, [Query.equal("orderId", order.id)])).map(mapOrderItem);
  const restoreStock = shouldRestoreStock(order.status);

  await runTransaction(async (tx) => {
    if (restoreStock) {
      for (const item of items) {
        if (item.variantId) {
          await tx.update(T.productVariants, item.variantId, { stock: Operator.increment(item.quantity) });
        }
      }
    }
    await tx.update(T.orders, order.id, { paymentStatus: "REFUNDED", status: "CANCELLED" });
    await tx.create(T.payments, crypto.randomUUID().replace(/-/g, ""), {
      orderId: order.id,
      famOrderId: null,
      utr: parsed.data.refundReference || null,
      senderName: null,
      amountPaise: order.advancePaise ?? order.totalPaise,
      status: "REFUNDED",
      rawPayload: jsonText({ source: "admin_refund_advance", refundReference: parsed.data.refundReference || null }),
    });
    await tx.create(T.orderEvents, crypto.randomUUID().replace(/-/g, ""), {
      orderId: order.id,
      status: "CANCELLED",
      note: `Advance refund recorded${parsed.data.refundReference ? ` (ref ${parsed.data.refundReference})` : ""} — send it from your UPI app to the customer's account`,
      createdByAdminId: admin.id,
    });
  });
  await writeAudit({
    actorProfileId: admin.id,
    action: "order.refund_advance",
    entityType: "Order",
    entityId: order.id,
    diff: {
      orderNumber: order.orderNumber,
      advancePaise: order.advancePaise,
      refundReference: parsed.data.refundReference || null,
      statusFrom: order.status,
      statusTo: "CANCELLED",
    },
  });

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${order.id}`);
  return { ok: true };
}

const notesSchema = z.object({
  orderId: z.string().regex(ROW_ID_PATTERN, "Invalid order id"),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
}).strict();

/** Internal admin notes (never shown to customers). */
export async function setOrderNotes(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = notesSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Invalid input." };

  const orderRow = await getRow(T.orders, parsed.data.orderId);
  if (!orderRow) return { ok: false, error: "Order not found." };
  const order = mapOrder(orderRow);

  await updateRow(T.orders, order.id, { notes: parsed.data.notes || null });
  await writeAudit({
    actorProfileId: admin.id,
    action: "order.notes",
    entityType: "Order",
    entityId: order.id,
    diff: { orderNumber: order.orderNumber },
  });
  revalidatePath(`/admin/orders/${order.id}`);
  return { ok: true };
}
