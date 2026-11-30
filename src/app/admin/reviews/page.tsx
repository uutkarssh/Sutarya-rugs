import type { Metadata } from "next";

import { db } from "@/lib/db";
import { ReviewModeration } from "@/components/admin/review-moderation";

export const metadata: Metadata = { title: "Reviews" };

/** Review moderation queue (spec Section J). */
export default async function AdminReviewsPage() {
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
