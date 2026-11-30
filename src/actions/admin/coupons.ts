"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/require-admin";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import type { ActionResult } from "@/actions/admin/products";

/** Coupon CRUD (spec Section J) with server-side rule validation. */

const couponInput = z
  .object({
    code: z.string().trim().min(3, "Code needs at least 3 characters").max(40).regex(/^[A-Za-z0-9_-]+$/, "Letters, digits, - and _ only").transform((v) => v.toUpperCase()),
    type: z.enum(["PERCENT", "FLAT"]),
    valueRupees: z.string().trim().min(1, "Value required"), // rupees; converted to paise
    minOrderRupees: z.string().trim().default("0"),
    maxDiscountRupees: z.string().trim().optional().or(z.literal("")),
    usageLimit: z.string().trim().optional().or(z.literal("")),
    startsAt: z.string().trim().optional().or(z.literal("")),
    expiresAt: z.string().trim().optional().or(z.literal("")),
    isActive: z.boolean().default(true),
  })
  .strict()
  .superRefine((data, ctx) => {
    const value = Number(data.valueRupees);
    if (!Number.isFinite(value) || value <= 0) {
      ctx.addIssue({ code: "custom", message: "Value must be a positive number", path: ["valueRupees"] });
      return;
    }
    if (data.type === "PERCENT" && (value < 1 || value > 100)) {
      ctx.addIssue({ code: "custom", message: "Percent value must be 1–100", path: ["valueRupees"] });
    }
    const minOrder = Number(data.minOrderRupees);
    if (!Number.isFinite(minOrder) || minOrder < 0) {
      ctx.addIssue({ code: "custom", message: "Minimum order must be zero or more", path: ["minOrderRupees"] });
    }
    if (data.maxDiscountRupees !== "" && data.maxDiscountRupees !== undefined) {
      const cap = Number(data.maxDiscountRupees);
      if (!Number.isFinite(cap) || cap <= 0) {
        ctx.addIssue({ code: "custom", message: "Max discount must be a positive number", path: ["maxDiscountRupees"] });
      }
    }
    if (data.usageLimit !== "" && data.usageLimit !== undefined) {
      const limit = Number(data.usageLimit);
      if (!Number.isInteger(limit) || limit < 1) {
        ctx.addIssue({ code: "custom", message: "Usage limit must be a whole number of 1 or more", path: ["usageLimit"] });
      }
    }
    if (data.startsAt && data.expiresAt && new Date(data.startsAt) >= new Date(data.expiresAt)) {
      ctx.addIssue({ code: "custom", message: "Start must be before expiry", path: ["expiresAt"] });
    }
  });

function parsePaise(rupees: string): number {
  return Math.round(Number(rupees) * 100);
}

export async function createCoupon(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = couponInput.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please fix the form." };
  }
  const d = parsed.data;

  const existing = await db.coupon.findUnique({ where: { code: d.code } });
  if (existing) return { ok: false, error: `Coupon ${d.code} already exists.` };

  const coupon = await db.coupon.create({
    data: {
      code: d.code,
      type: d.type,
      value: d.type === "PERCENT" ? Math.round(Number(d.valueRupees)) : parsePaise(d.valueRupees),
      minOrderPaise: parsePaise(d.minOrderRupees),
      maxDiscountPaise: d.maxDiscountRupees ? parsePaise(d.maxDiscountRupees) : null,
      usageLimit: d.usageLimit ? Number(d.usageLimit) : null,
      startsAt: d.startsAt ? new Date(d.startsAt) : null,
      expiresAt: d.expiresAt ? new Date(d.expiresAt) : null,
      isActive: d.isActive,
    },
  });

  await writeAudit({
    actorProfileId: admin.id,
    action: "coupon.create",
    entityType: "Coupon",
    entityId: coupon.id,
    diff: { code: coupon.code },
  });
  revalidatePath("/admin/coupons");
  return { ok: true, id: coupon.id };
}

export async function updateCoupon(id: string, payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = couponInput.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please fix the form." };
  }
  const d = parsed.data;

  const existing = await db.coupon.findUnique({ where: { id } });
  if (!existing) return { ok: false, error: "Coupon not found." };
  if (d.code !== existing.code) {
    const clash = await db.coupon.findFirst({ where: { code: d.code, NOT: { id } } });
    if (clash) return { ok: false, error: `Coupon ${d.code} already exists.` };
  }

  await db.coupon.update({
    where: { id },
    data: {
      code: d.code,
      type: d.type,
      value: d.type === "PERCENT" ? Math.round(Number(d.valueRupees)) : parsePaise(d.valueRupees),
      minOrderPaise: parsePaise(d.minOrderRupees),
      maxDiscountPaise: d.maxDiscountRupees ? parsePaise(d.maxDiscountRupees) : null,
      usageLimit: d.usageLimit ? Number(d.usageLimit) : null,
      startsAt: d.startsAt ? new Date(d.startsAt) : null,
      expiresAt: d.expiresAt ? new Date(d.expiresAt) : null,
      isActive: d.isActive,
    },
  });
  await writeAudit({
    actorProfileId: admin.id,
    action: "coupon.update",
    entityType: "Coupon",
    entityId: id,
    diff: { code: d.code, active: d.isActive },
  });
  revalidatePath("/admin/coupons");
  return { ok: true, id };
}

export async function deleteCoupon(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const coupon = await db.coupon.findUnique({ where: { id } });
  if (!coupon) return { ok: false, error: "Coupon not found." };

  // Coupons referenced by orders are deactivated rather than deleted, so
  // order history keeps its context.
  const usedByOrders = await db.order.count({ where: { couponCode: coupon.code } });
  if (usedByOrders > 0) {
    await db.coupon.update({ where: { id }, data: { isActive: false } });
    await writeAudit({
      actorProfileId: admin.id,
      action: "coupon.deactivate",
      entityType: "Coupon",
      entityId: id,
      diff: { code: coupon.code, reason: `used by ${usedByOrders} orders` },
    });
    revalidatePath("/admin/coupons");
    return { ok: false, error: `This coupon is used by ${usedByOrders} order(s) — deactivated instead of deleted.` };
  }

  await db.coupon.delete({ where: { id } });
  await writeAudit({
    actorProfileId: admin.id,
    action: "coupon.delete",
    entityType: "Coupon",
    entityId: id,
    diff: { code: coupon.code },
  });
  revalidatePath("/admin/coupons");
  return { ok: true };
}
