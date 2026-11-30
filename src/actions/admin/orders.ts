"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Operator, Query } from "node-appwrite";

import { requireAdmin } from "@/lib/auth/require-admin";
import { createRow, getRow, listRows, runTransaction, T, updateRow, ROW_ID_PATTERN } from "@/lib/appwrite/tables";
import { mapOrder, mapOrderItem, jsonText } from "@/lib/appwrite/models";
import { writeAudit } from "@/lib/audit";
import { canTransition, shouldRestoreStock } from "@/lib/orders-status";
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
    // Stock restore on cancellation of un-fulfilled orders (spec K.3).
    if (restoreStock) {
      for (const item of items) {
        if (item.variantId) {
          await tx.update(T.productVariants, item.variantId, { stock: Operator.increment(item.quantity) });
        }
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

/** Mark a COD order as paid (money collected at the door). */
export async function markCodPaid(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = codPaidSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Invalid input." };

  const orderRow = await getRow(T.orders, parsed.data.orderId);
  if (!orderRow) return { ok: false, error: "Order not found." };
  const order = mapOrder(orderRow);
  if (order.paymentMethod !== "COD") return { ok: false, error: "Not a COD order." };
  if (order.paymentStatus === "PAID") return { ok: false, error: "Already marked paid." };

  await runTransaction(async (tx) => {
    await tx.update(T.orders, order.id, { paymentStatus: "PAID" });
    await tx.create(T.orderEvents, crypto.randomUUID().replace(/-/g, ""), {
      orderId: order.id,
      status: order.status,
      note: "COD payment collected",
      createdByAdminId: admin.id,
    });
    await tx.create(T.payments, crypto.randomUUID().replace(/-/g, ""), {
      orderId: order.id,
      razorpayOrderId: null,
      razorpayPaymentId: null,
      signature: null,
      amountPaise: order.totalPaise,
      status: "CAPTURED",
      rawPayload: jsonText({ source: "admin_cod_collected", method: "COD" }),
    });
  });
  await writeAudit({
    actorProfileId: admin.id,
    action: "order.cod_paid",
    entityType: "Order",
    entityId: order.id,
    diff: { orderNumber: order.orderNumber, amountPaise: order.totalPaise },
  });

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
