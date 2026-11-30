"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/require-admin";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { canTransition, shouldRestoreStock } from "@/lib/orders-status";
import type { ActionResult } from "@/actions/admin/products";

/**
 * Admin order actions (spec Section J). Every mutation checks requireAdmin(),
 * enforces allowed status transitions, restores stock on qualifying
 * cancellations, and writes the audit log.
 */

const statusSchema = z.object({
  orderId: z.string().cuid(),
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

  const order = await db.order.findUnique({ where: { id: parsed.data.orderId }, include: { items: true } });
  if (!order) return { ok: false, error: "Order not found." };

  const to = parsed.data.status;
  if (!canTransition(order.status, to)) {
    return { ok: false, error: `Cannot move an order from ${order.status} to ${to}.` };
  }

  await db.$transaction(async (tx) => {
    // Stock restore on cancellation of un-fulfilled orders (spec K.3).
    if (to === "CANCELLED" && shouldRestoreStock(order.status)) {
      for (const item of order.items) {
        if (item.variantId) {
          await tx.productVariant.update({
            where: { id: item.variantId },
            data: { stock: { increment: item.quantity } },
          });
        }
      }
    }

    await tx.order.update({
      where: { id: order.id },
      data: {
        status: to,
        // A cancelled order that was paid keeps its payment status for
        // refund handling; unpaid online orders become FAILED implicitly
        // through the webhook only.
      },
    });
    await tx.orderEvent.create({
      data: {
        orderId: order.id,
        status: to,
        note: parsed.data.note || null,
        createdByAdminId: admin.id,
      },
    });
  });

  await writeAudit({
    actorProfileId: admin.id,
    action: "order.status",
    entityType: "Order",
    entityId: order.id,
    diff: { orderNumber: order.orderNumber, from: order.status, to, stockRestored: to === "CANCELLED" && shouldRestoreStock(order.status) },
  });

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${order.id}`);
  return { ok: true };
}

const trackingSchema = z.object({
  orderId: z.string().cuid(),
  courierName: z.string().trim().min(1, "Courier name required").max(80),
  trackingNumber: z.string().trim().min(3, "Tracking number required").max(80),
}).strict();

export async function setOrderTracking(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();

  const parsed = trackingSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const order = await db.order.findUnique({ where: { id: parsed.data.orderId } });
  if (!order) return { ok: false, error: "Order not found." };

  await db.order.update({
    where: { id: order.id },
    data: { courierName: parsed.data.courierName, trackingNumber: parsed.data.trackingNumber },
  });
  await db.orderEvent.create({
    data: {
      orderId: order.id,
      status: order.status,
      note: `Tracking set: ${parsed.data.courierName} ${parsed.data.trackingNumber}`,
      createdByAdminId: admin.id,
    },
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

const codPaidSchema = z.object({ orderId: z.string().cuid() }).strict();

/** Mark a COD order as paid (money collected at the door). */
export async function markCodPaid(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = codPaidSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Invalid input." };

  const order = await db.order.findUnique({ where: { id: parsed.data.orderId } });
  if (!order) return { ok: false, error: "Order not found." };
  if (order.paymentMethod !== "COD") return { ok: false, error: "Not a COD order." };
  if (order.paymentStatus === "PAID") return { ok: false, error: "Already marked paid." };

  await db.order.update({ where: { id: order.id }, data: { paymentStatus: "PAID" } });
  await db.orderEvent.create({
    data: { orderId: order.id, status: order.status, note: "COD payment collected", createdByAdminId: admin.id },
  });
  await db.payment.create({
    data: {
      orderId: order.id,
      amountPaise: order.totalPaise,
      status: "CAPTURED",
      rawPayload: { source: "admin_cod_collected", method: "COD" },
    },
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
  orderId: z.string().cuid(),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
}).strict();

/** Internal admin notes (never shown to customers). */
export async function setOrderNotes(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = notesSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Invalid input." };

  const order = await db.order.findUnique({ where: { id: parsed.data.orderId } });
  if (!order) return { ok: false, error: "Order not found." };

  await db.order.update({ where: { id: order.id }, data: { notes: parsed.data.notes || null } });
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
