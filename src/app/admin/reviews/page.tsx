import type { Metadata } from "next";
import { Query } from "node-appwrite";

import { getRow, listRows, T } from "@/lib/appwrite/tables";
import { mapProduct, mapProfile, mapReview } from "@/lib/appwrite/models";
import { ReviewModeration } from "@/components/admin/review-moderation";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Reviews" };

/** Review moderation queue (spec Section J). */
export default async function AdminReviewsPage() {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const reviewRows = await listRows(T.reviews, [
    Query.orderAsc("status"),
    Query.orderDesc("$createdAt"),
    Query.limit(200),
  ], { all: false });
  const reviews = reviewRows.map(mapReview);
  if (reviews.length === 0) return <ReviewModeration reviews={[]} />;

  const [productRows, profileRows] = await Promise.all([
    Promise.all([...new Set(reviews.map((r) => r.productId))].map((id) => getRow(T.products, id))),
    Promise.all([...new Set(reviews.map((r) => r.profileId))].map((id) => getRow(T.profiles, id))),
  ]);
  const products = productRows.filter((r): r is NonNullable<typeof r> => r !== null).map(mapProduct);
  const profiles = profileRows.filter((r): r is NonNullable<typeof r> => r !== null).map(mapProfile);

  return (
    <ReviewModeration
      reviews={reviews.map((review) => {
        const product = products.find((p) => p.id === review.productId);
        const profile = profiles.find((p) => p.id === review.profileId);
        return {
          id: review.id,
          rating: review.rating,
          title: review.title,
          body: review.body,
          status: review.status,
          createdAt: review.createdAt,
          product: { name: product?.name ?? "", slug: product?.slug ?? "" },
          profile: { name: profile?.name ?? "", email: profile?.email ?? "" },
        };
      })}
    />
  );
}
