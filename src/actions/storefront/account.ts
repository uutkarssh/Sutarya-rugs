"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Query } from "node-appwrite";

import { createRow, deleteRow, getRow, listRows, T, updateRow } from "@/lib/appwrite/tables";
import { mapAddress } from "@/lib/appwrite/models";
import { getSessionUser } from "@/lib/auth/session";
import { addressSchema } from "@/lib/validation/auth";
import { ROW_ID_PATTERN } from "@/lib/appwrite/tables";

/** Account actions (spec Section I): addresses and profile. All ownership-checked. */

const addressIdSchema = z.object({ addressId: z.string().regex(ROW_ID_PATTERN, "Invalid address id") }).strict();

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
  const existingRows = await listRows(T.addresses, [Query.equal("profileId", user.id)]);
  const existing = existingRows.map(mapAddress);
  if (d.isDefault) {
    await Promise.all(
      existing.filter((a) => a.isDefault).map((a) => updateRow(T.addresses, a.id, { isDefault: false })),
    );
  }
  await createRow(T.addresses, crypto.randomUUID().replace(/-/g, ""), {
    profileId: user.id,
    name: d.name,
    phone: d.phone,
    line1: d.line1,
    line2: d.line2 || null,
    city: d.city,
    state: d.state,
    pincode: d.pincode,
    country: d.country,
    isDefault: d.isDefault || existing.length === 0,
  });
  revalidatePath("/account/addresses");
  return { ok: true };
}

export async function updateAddress(addressId: string, payload: unknown): Promise<{ ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };

  // OWNERSHIP: the address must belong to the caller (spec Section L).
  const existingRow = await getRow(T.addresses, addressId);
  const existing = existingRow ? mapAddress(existingRow) : null;
  if (!existing || existing.profileId !== user.id) return { ok: false, error: "Address not found." };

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
    const others = (await listRows(T.addresses, [Query.equal("profileId", user.id)])).map(mapAddress);
    await Promise.all(
      others.filter((a) => a.isDefault && a.id !== addressId).map((a) => updateRow(T.addresses, a.id, { isDefault: false })),
    );
  }
  await updateRow(T.addresses, addressId, {
    name: d.name,
    phone: d.phone,
    line1: d.line1,
    line2: d.line2 || null,
    city: d.city,
    state: d.state,
    pincode: d.pincode,
    country: d.country,
    isDefault: d.isDefault,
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
  const row = await getRow(T.addresses, parsed.data.addressId);
  if (!row || (row as { profileId?: string }).profileId !== user.id) {
    return { ok: false, error: "Address not found." };
  }
  await deleteRow(T.addresses, parsed.data.addressId);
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

  // Never touch role/email here — only name and phone.
  await updateRow(T.profiles, user.id, { name: d.name, phone });
  revalidatePath("/account/profile");
  return { ok: true };
}
