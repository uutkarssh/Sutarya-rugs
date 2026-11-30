"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { addressSchema } from "@/lib/validation/auth";

/** Account actions (spec Section I): addresses and profile. All ownership-checked. */

const addressIdSchema = z.object({ addressId: z.string().cuid() }).strict();

export async function addAddress(payload: unknown): Promise<{ ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };

  const parsed = addressSchema.safeParse(payload);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };
  }
  const d = parsed.data;

  // Only one default at a time.
  if (d.isDefault) {
    await db.address.updateMany({ where: { profileId: user.id, isDefault: true }, data: { isDefault: false } });
  }
  const existing = await db.address.count({ where: { profileId: user.id } });
  await db.address.create({
    data: {
      profileId: user.id,
      name: d.name,
      phone: d.phone,
      line1: d.line1,
      line2: d.line2 || null,
      city: d.city,
      state: d.state,
      pincode: d.pincode,
      country: d.country,
      isDefault: d.isDefault || existing === 0,
    },
  });
  revalidatePath("/account/addresses");
  return { ok: true };
}

export async function updateAddress(addressId: string, payload: unknown): Promise<{ ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };

  // OWNERSHIP: the address must belong to the caller (spec Section L).
  const existing = await db.address.findFirst({ where: { id: addressId, profileId: user.id } });
  if (!existing) return { ok: false, error: "Address not found." };

  const parsed = addressSchema.safeParse(payload);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };
  }
  const d = parsed.data;

  if (d.isDefault) {
    await db.address.updateMany({ where: { profileId: user.id, isDefault: true }, data: { isDefault: false } });
  }
  await db.address.update({
    where: { id: addressId },
    data: {
      name: d.name,
      phone: d.phone,
      line1: d.line1,
      line2: d.line2 || null,
      city: d.city,
      state: d.state,
      pincode: d.pincode,
      country: d.country,
      isDefault: d.isDefault,
    },
  });
  revalidatePath("/account/addresses");
  return { ok: true };
}

export async function deleteAddress(payload: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };

  const parsed = addressIdSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Invalid input." };

  // Ownership scoped delete — can never remove another user's address.
  const deleted = await db.address.deleteMany({ where: { id: parsed.data.addressId, profileId: user.id } });
  if (deleted.count === 0) return { ok: false, error: "Address not found." };
  revalidatePath("/account/addresses");
  return { ok: true };
}

const profileSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your name").max(100),
    phone: z
      .string()
      .refine((v) => v === "" || /^[6-9]\d{9}$/.test(v.replace(/\D/g, "").replace(/^(91|0)/, "")), "Enter a valid 10-digit Indian mobile number"),
  })
  .strict();

export async function updateProfile(payload: unknown): Promise<{ ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };

  const parsed = profileSchema.safeParse(payload);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };
  }
  const d = parsed.data;
  const phone = d.phone === "" ? null : d.phone.replace(/\D/g, "").replace(/^(91|0)/, "");

  await db.profile.update({ where: { id: user.id }, data: { name: d.name, phone } });
  revalidatePath("/account/profile");
  return { ok: true };
}
