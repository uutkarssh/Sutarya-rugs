"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/require-admin";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import type { ActionResult } from "@/actions/admin/products";

/**
 * Store settings (spec Section J): store details, announcement, WhatsApp
 * number, shipping rules (weight bands, free threshold, COD), low-stock
 * threshold. One action per settings group; every write is audited and the
 * storefront picks changes up immediately (single source of truth).
 */

const storeSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    tagline: z.string().trim().max(120),
    email: z.string().trim().email(),
    phone: z.string().trim().max(20),
    whatsappNumber: z
      .string()
      .trim()
      .refine((v) => v === "" || /^\d{10,15}$/.test(v), "WhatsApp: 10–15 digits, digits only (e.g. 919876543210)")
      .transform((v) => (v === "" ? null : v)),
    address: z.string().trim().max(200),
  })
  .strict();

const announcementSchema = z
  .object({
    enabled: z.boolean(),
    text: z.string().trim().max(160),
  })
  .strict();

const shippingSchema = z
  .object({
    freeThresholdRupees: z.string().trim().min(1),
    bands: z
      .array(
        z.object({
          maxKg: z.string().trim().optional().or(z.literal("")), // "" = catch-all
          feeRupees: z.string().trim().min(1),
          label: z.string().trim().max(40).optional().or(z.literal("")),
        }),
      )
      .max(10),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!Number.isFinite(Number(data.freeThresholdRupees)) || Number(data.freeThresholdRupees) < 0) {
      ctx.addIssue({ code: "custom", message: "Free-shipping threshold must be zero or more", path: ["freeThresholdRupees"] });
    }
    let previousMax = 0;
    for (const [i, band] of data.bands.entries()) {
      const fee = Number(band.feeRupees);
      if (!Number.isFinite(fee) || fee < 0) {
        ctx.addIssue({ code: "custom", message: "Band fee must be zero or more", path: ["bands", i, "feeRupees"] });
      }
      if (band.maxKg === "") continue; // catch-all must be last — checked below
      const maxKg = Number(band.maxKg);
      if (!Number.isFinite(maxKg) || maxKg <= 0) {
        ctx.addIssue({ code: "custom", message: "Band weight must be a positive number", path: ["bands", i, "maxKg"] });
      } else if (maxKg <= previousMax) {
        ctx.addIssue({ code: "custom", message: "Band weights must increase", path: ["bands", i, "maxKg"] });
      } else {
        previousMax = maxKg;
      }
    }
    const lastIsCatchAll = data.bands.length > 0 && data.bands[data.bands.length - 1].maxKg === "";
    if (data.bands.length > 0 && !lastIsCatchAll) {
      ctx.addIssue({ code: "custom", message: "The last band should be the catch-all (leave weight empty)", path: ["bands"] });
    }
  });

const codSchema = z
  .object({
    enabled: z.boolean(),
    maxOrderRupees: z.string().trim().min(1),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!Number.isFinite(Number(data.maxOrderRupees)) || Number(data.maxOrderRupees) < 0) {
      ctx.addIssue({ code: "custom", message: "COD limit must be zero or more", path: ["maxOrderRupees"] });
    }
  });

const lowStockSchema = z
  .object({ lowStockThreshold: z.string().trim().min(1) })
  .strict()
  .superRefine((data, ctx) => {
    const n = Number(data.lowStockThreshold);
    if (!Number.isInteger(n) || n < 0 || n > 10000) {
      ctx.addIssue({ code: "custom", message: "Low-stock threshold must be a whole number", path: ["lowStockThreshold"] });
    }
  });

const rupeesToPaise = (rupees: string): number => Math.round(Number(rupees) * 100);

export async function updateStoreSettings(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = storeSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please fix the form." };

  await db.siteSetting.upsert({
    where: { key: "store" },
    create: { key: "store", value: parsed.data },
    update: { value: parsed.data },
  });
  await writeAudit({
    actorProfileId: admin.id,
    action: "settings.store",
    entityType: "SiteSetting",
    entityId: "store",
    diff: { whatsapp: parsed.data.whatsappNumber !== null },
  });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
  return { ok: true };
}

export async function updateAnnouncementSettings(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = announcementSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please fix the form." };

  await db.siteSetting.upsert({
    where: { key: "announcement" },
    create: { key: "announcement", value: parsed.data },
    update: { value: parsed.data },
  });
  await writeAudit({
    actorProfileId: admin.id,
    action: "settings.announcement",
    entityType: "SiteSetting",
    entityId: "announcement",
    diff: { enabled: parsed.data.enabled },
  });
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
  return { ok: true };
}

export async function updateShippingSettings(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = shippingSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please fix the form." };
  const d = parsed.data;

  const value = {
    freeThresholdPaise: rupeesToPaise(d.freeThresholdRupees),
    bands: d.bands.map((band, i) => ({
      maxKg: band.maxKg === "" || band.maxKg === undefined ? null : Number(band.maxKg),
      feePaise: rupeesToPaise(band.feeRupees),
      label: band.label || (band.maxKg === "" ? `Band ${i + 1}` : `Up to ${band.maxKg} kg`),
    })),
  };

  await db.siteSetting.upsert({
    where: { key: "shipping" },
    create: { key: "shipping", value },
    update: { value },
  });
  await writeAudit({
    actorProfileId: admin.id,
    action: "settings.shipping",
    entityType: "SiteSetting",
    entityId: "shipping",
    diff: { bands: value.bands.length, freeThresholdPaise: value.freeThresholdPaise },
  });
  revalidatePath("/admin/settings");
  revalidatePath("/cart");
  return { ok: true };
}

export async function updateCodSettings(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = codSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please fix the form." };

  const value = { enabled: parsed.data.enabled, maxOrderPaise: rupeesToPaise(parsed.data.maxOrderRupees) };
  await db.siteSetting.upsert({
    where: { key: "cod" },
    create: { key: "cod", value },
    update: { value },
  });
  await writeAudit({
    actorProfileId: admin.id,
    action: "settings.cod",
    entityType: "SiteSetting",
    entityId: "cod",
    diff: value,
  });
  revalidatePath("/admin/settings");
  revalidatePath("/checkout");
  return { ok: true };
}

export async function updateLowStockSettings(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = lowStockSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please fix the form." };

  const value = { lowStockThreshold: Number(parsed.data.lowStockThreshold) };
  await db.siteSetting.upsert({
    where: { key: "lowStockThreshold" },
    create: { key: "lowStockThreshold", value },
    update: { value },
  });
  await writeAudit({
    actorProfileId: admin.id,
    action: "settings.low_stock",
    entityType: "SiteSetting",
    entityId: "lowStockThreshold",
    diff: value,
  });
  revalidatePath("/admin/settings");
  revalidatePath("/admin");
  return { ok: true };
}
