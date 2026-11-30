"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/require-admin";
import { getRow, T, updateRow, ROW_ID_PATTERN } from "@/lib/appwrite/tables";
import { mapProduct, mapReview } from "@/lib/appwrite/models";
import { writeAudit } from "@/lib/audit";
import type { ActionResult } from "@/actions/admin/products";

/** Review moderation (spec Section J): approve or reject. */

const reviewAction = z
  .object({
    reviewId: z.string().regex(ROW_ID_PATTERN, "Invalid review id"),
    decision: z.enum(["APPROVED", "REJECTED"]),
  })
  .strict();

export async function moderateReview(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = reviewAction.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Invalid input." };

  const reviewRow = await getRow(T.reviews, parsed.data.reviewId);
  if (!reviewRow) return { ok: false, error: "Review not found." };
  const review = mapReview(reviewRow);
  const productRow = await getRow(T.products, review.productId);
  const productSlug = productRow ? mapProduct(productRow).slug : null;

  await updateRow(T.reviews, review.id, { status: parsed.data.decision });
  await writeAudit({
    actorProfileId: admin.id,
    action: "review.moderate",
    entityType: "Review",
    entityId: review.id,
    diff: { from: review.status, to: parsed.data.decision, product: productSlug },
  });

  revalidatePath("/admin/reviews");
  if (productSlug) revalidatePath(`/products/${productSlug}`);
  return { ok: true };
}

/** Enquiry inbox: status changes (spec Section J). */
const enquiryAction = z
  .object({
    enquiryId: z.string().regex(ROW_ID_PATTERN, "Invalid enquiry id"),
    status: z.enum(["NEW", "IN_PROGRESS", "CLOSED"]),
  })
  .strict();

export async function setEnquiryStatus(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = enquiryAction.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Invalid input." };

  const enquiryRow = await getRow(T.enquiries, parsed.data.enquiryId);
  if (!enquiryRow) return { ok: false, error: "Enquiry not found." };
  const from = enquiryRow.status as string;

  await updateRow(T.enquiries, enquiryRow.$id, { status: parsed.data.status });
  await writeAudit({
    actorProfileId: admin.id,
    action: "enquiry.status",
    entityType: "Enquiry",
    entityId: enquiryRow.$id,
    diff: { from, to: parsed.data.status },
  });
  revalidatePath("/admin/enquiries");
  return { ok: true };
}
