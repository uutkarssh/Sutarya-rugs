import "server-only";

import { Query } from "node-appwrite";

import { getRow, listRows, T } from "@/lib/appwrite/tables";
import { mapOrder, mapOrderItem, mapProfile, mapReview, mapVariant } from "@/lib/appwrite/models";
import { withData } from "@/lib/appwrite/client";
import type { SessionUser } from "@/lib/auth/session";

/**
 * Review reads shared by the product page: approved reviews with author
 * names, and the current user's review eligibility (verified buyer with a
 * DELIVERED order containing this product, no existing review).
 */

export type PublicReview = {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  authorName: string | null;
  createdAt: Date;
};

export async function getApprovedReviews(productId: string): Promise<PublicReview[]> {
  return withData("product.reviews", [] as PublicReview[], async () => {
    const reviewRows = await listRows(T.reviews, [
      Query.equal("productId", productId),
      Query.equal("status", "APPROVED"),
      Query.orderDesc("$createdAt"),
    ]);
    const reviews = reviewRows.map(mapReview);
    if (reviews.length === 0) return [];

    const profileRows = await Promise.all([...new Set(reviews.map((r) => r.profileId))].map((id) => getRow(T.profiles, id)));
    const profiles = profileRows.filter((r): r is NonNullable<typeof r> => r !== null).map(mapProfile);
    const nameById = new Map(profiles.map((p) => [p.id, p.name]));

    return reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body,
      authorName: nameById.get(r.profileId) ?? null,
      createdAt: r.createdAt,
    }));
  });
}

/** Verified-buyer check: a DELIVERED order of this user containing the product. */
export async function hasDeliveredOrderForProduct(profileId: string, productId: string): Promise<boolean> {
  const orderRows = await listRows(T.orders, [Query.equal("profileId", profileId), Query.equal("status", "DELIVERED")]);
  const delivered = orderRows.map(mapOrder);
  if (delivered.length === 0) return false;

  const itemRows = await listRows(T.orderItems, [Query.equal("orderId", delivered.map((o) => o.id))]);
  const items = itemRows.map(mapOrderItem).filter((i) => i.variantId);
  if (items.length === 0) return false;

  const variantRows = await Promise.all([...new Set(items.map((i) => i.variantId!))].map((id) => getRow(T.productVariants, id)));
  const variants = variantRows.filter((r): r is NonNullable<typeof r> => r !== null).map(mapVariant);
  return items.some((item) => variants.find((v) => v.id === item.variantId)?.productId === productId);
}

export async function getReviewEligibility(
  sessionUser: SessionUser | null,
  productId: string,
): Promise<{ alreadyReviewed: boolean; canReview: boolean }> {
  if (!sessionUser) return { alreadyReviewed: false, canReview: false };
  const existing = await listRows(T.reviews, [
    Query.equal("profileId", sessionUser.id),
    Query.equal("productId", productId),
    Query.limit(1),
  ], { all: false });
  const alreadyReviewed = existing.length > 0;
  if (alreadyReviewed) return { alreadyReviewed: true, canReview: false };
  const canReview = await hasDeliveredOrderForProduct(sessionUser.id, productId);
  return { alreadyReviewed, canReview };
}
