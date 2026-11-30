import type { Metadata } from "next";

import { db } from "@/lib/db";
import { ReviewModeration } from "@/components/admin/review-moderation";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Reviews" };

/** Review moderation queue (spec Section J). */
export default async function AdminReviewsPage() {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const reviews = await db.review.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 200,
    include: {
      product: { select: { name: true, slug: true } },
      profile: { select: { name: true, email: true } },
    },
  });

  return <ReviewModeration reviews={reviews} />;
}
