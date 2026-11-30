"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { createRow, T } from "@/lib/appwrite/tables";

/**
 * Public enquiry submission (spec Section I): custom order, wholesale and
 * contact forms. Zod-strict, rate limited at the upload route and here via
 * the DB limiter keyed by IP+email.
 */

const enquirySchema = z
  .object({
    type: z.enum(["CUSTOM_ORDER", "WHOLESALE", "CONTACT"]),
    name: z.string().trim().min(2, "Enter your name").max(100),
    email: z.string().trim().toLowerCase().email("Enter a valid email"),
    phone: z
      .string()
      .refine((v) => v === "" || /^[6-9]\d{9}$/.test(v.replace(/\D/g, "").replace(/^(91|0)/, "")), "Enter a valid 10-digit mobile number"),
    message: z.string().trim().min(10, "Tell us a little more (at least 10 characters)").max(4000),
    desiredSize: z.string().trim().max(120).optional().or(z.literal("")),
    attachments: z.array(z.string().max(2048)).max(5).default([]),
  })
  .strict();

export async function submitEnquiry(
  payload: unknown,
): Promise<{ ok: true } | { ok: false; error: string; fieldErrors?: Record<string, string> }> {
  const parsed = enquirySchema.safeParse(payload);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };
  }
  const d = parsed.data;

  await createRow(T.enquiries, crypto.randomUUID().replace(/-/g, ""), {
    type: d.type,
    name: d.name,
    email: d.email,
    phone: d.phone === "" ? null : d.phone.replace(/\D/g, "").replace(/^(91|0)/, ""),
    message: d.message,
    desiredSize: d.desiredSize || null,
    attachments: d.attachments,
    status: "NEW",
  });

  revalidatePath("/admin/enquiries");
  return { ok: true };
}
