"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/require-admin";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import type { ActionResult } from "@/actions/admin/products";

/** Review moderation (spec Section J): approve or reject. */

const reviewAction = z
  .object({
    reviewId: z.string().cuid(),
    decision: z.enum(["APPROVED", "REJECTED"]),
  })
  .strict();

export async function moderateReview(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = reviewAction.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Invalid input." };

  const review = await db.review.findUnique({
    where: { id: parsed.data.reviewId },
    include: { product: { select: { slug: true } } },
  });
  if (!review) return { ok: false, error: "Review not found." };

  await db.review.update({
    where: { id: review.id },
    data: { status: parsed.data.decision },
  });
  await writeAudit({
    actorProfileId: admin.id,
    action: "review.moderate",
    entityType: "Review",
    entityId: review.id,
    diff: { from: review.status, to: parsed.data.decision, product: review.product.slug },
  });

  revalidatePath("/admin/reviews");
  if (review.product.slug) revalidatePath(`/products/${review.product.slug}`);
  return { ok: true };
}

/** Enquiry inbox: status changes (spec Section J). */
const enquiryAction = z
  .object({
    enquiryId: z.string().cuid(),
    status: z.enum(["NEW", "IN_PROGRESS", "CLOSED"]),
  })
  .strict();

export async function setEnquiryStatus(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = enquiryAction.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Invalid input." };

  const enquiry = await db.enquiry.findUnique({ where: { id: parsed.data.enquiryId } });
  if (!enquiry) return { ok: false, error: "Enquiry not found." };

  await db.enquiry.update({ where: { id: enquiry.id }, data: { status: parsed.data.status } });
  await writeAudit({
    actorProfileId: admin.id,
    action: "enquiry.status",
    entityType: "Enquiry",
    entityId: enquiry.id,
    diff: { from: enquiry.status, to: parsed.data.status },
  });
  revalidatePath("/admin/enquiries");
  return { ok: true };
}
