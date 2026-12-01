"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/require-admin";
import { upsertRow, T } from "@/lib/appwrite/tables";
import { jsonText } from "@/lib/appwrite/models";
import { writeAudit } from "@/lib/audit";
import { SETTINGS_CACHE_TAG } from "@/lib/settings";
import type { ActionResult } from "@/actions/admin/products";

/**
 * Store settings (spec Section J): store details, announcement, WhatsApp
 * number, shipping rules (weight bands, free threshold, COD), low-stock
 * threshold. One action per settings group; every write is audited and the
 * storefront picks changes up immediately (single source of truth).
 *
 * Settings rows are keyed by $id = the settings key ("store", "shipping",
 * …); the value is stored as serialized JSON text and parsed on read.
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
    socialSameAs: z.string().trim().max(2000).optional().or(z.literal("")),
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
    advancePercent: z.string().trim().min(1),
    refundPolicyText: z.string().trim().max(600),
    serviceablePincodes: z.string().trim().max(4000),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!Number.isFinite(Number(data.maxOrderRupees)) || Number(data.maxOrderRupees) < 0) {
      ctx.addIssue({ code: "custom", message: "COD limit must be zero or more", path: ["maxOrderRupees"] });
    }
    const pct = Number(data.advancePercent);
    if (!Number.isInteger(pct) || pct < 1 || pct > 100) {
      ctx.addIssue({ code: "custom", message: "Advance must be a whole number between 1 and 100", path: ["advancePercent"] });
    }
    const pincodes = data.serviceablePincodes.split(/[\s,;]+/).map((p) => p.trim()).filter(Boolean);
    for (const [i, p] of pincodes.entries()) {
      if (!/^[1-9]\d{5}$/.test(p)) {
        ctx.addIssue({ code: "custom", message: `"${p}" is not a valid 6-digit pincode`, path: ["serviceablePincodes", i] });
      }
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

async function saveSetting(key: string, value: unknown): Promise<void> {
  await upsertRow(T.siteSettings, key, { value: jsonText(value) });
  // Bust the cross-request settings cache so the storefront sees the change
  // immediately (unstable_cache is tag-scoped, not path-scoped).
  updateTag(SETTINGS_CACHE_TAG);
}

export async function updateStoreSettings(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = storeSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please fix the form." };

  await saveSetting("store", parsed.data);
  // Social profile URLs (schema sameAs) live in their own settings row.
  const sameAs = (parsed.data.socialSameAs ?? "")
    .split(/[\s,]+/)
    .map((u) => u.trim())
    .filter((u) => /^https:\/\//.test(u));
  await saveSetting("social", { sameAs });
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

  await saveSetting("announcement", parsed.data);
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

  await saveSetting("shipping", value);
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

  const value = {
    enabled: parsed.data.enabled,
    maxOrderPaise: rupeesToPaise(parsed.data.maxOrderRupees),
    advancePercent: Math.min(100, Math.max(1, Number(parsed.data.advancePercent))),
    refundPolicyText: parsed.data.refundPolicyText,
    serviceablePincodes: parsed.data.serviceablePincodes
      .split(/[\s,;]+/)
      .map((p) => p.trim())
      .filter(Boolean),
  };
  await saveSetting("cod", value);
  await writeAudit({
    actorProfileId: admin.id,
    action: "settings.cod",
    entityType: "SiteSetting",
    entityId: "cod",
    diff: { ...value, serviceablePincodes: value.serviceablePincodes.length },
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
  await saveSetting("lowStockThreshold", value);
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
