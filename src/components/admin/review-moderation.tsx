"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";

import { moderateReview } from "@/actions/admin/moderation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type ReviewRow = {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: Date;
  product: { name: string; slug: string };
  profile: { name: string | null; email: string } | null;
};

function Stars({ rating }: { rating: number }) {
  return (
    <span aria-label={`${rating} out of 5 stars`}>
      {"★".repeat(rating)}
      <span className="text-muted-foreground/40">{"★".repeat(5 - rating)}</span>
    </span>
  );
}

export function ReviewModeration({ reviews }: { reviews: ReviewRow[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);

  async function decide(reviewId: string, decision: "APPROVED" | "REJECTED") {
    setBusyId(reviewId);
    try {
      const result = await moderateReview({ reviewId, decision });
      if (result.ok) {
        toast.success(decision === "APPROVED" ? "Review approved — now visible on the product page" : "Review rejected");
        router.refresh();
      } else {
        toast.error(result.error ?? "Failed");
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Reviews</h1>
        <p className="text-sm text-muted-foreground">
          {reviews.filter((r) => r.status === "PENDING").length} pending · only approved reviews appear on the storefront
        </p>
      </div>

      {reviews.length === 0 ? (
        <p className="rounded-card border border-dashed border-sand-deep bg-card p-10 text-center text-sm text-muted-foreground">
          No reviews yet. Reviews arrive when customers who received a delivered order write one.
        </p>
      ) : (
        <ul className="space-y-4">
          {reviews.map((review) => (
            <li key={review.id}>
              <Card>
                <CardContent className="space-y-2 p-5">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <Stars rating={review.rating} />
                    <Badge variant={review.status === "PENDING" ? "warning" : review.status === "APPROVED" ? "success" : "secondary"}>
                      {review.status.toLowerCase()}
                    </Badge>
                    <span className="text-xs text-muted-foreground">{new Date(review.createdAt).toLocaleDateString("en-IN")}</span>
                  </div>
                  {review.title && <p className="font-medium">{review.title}</p>}
                  {review.body && <p className="whitespace-pre-line text-sm text-muted-foreground">{review.body}</p>}
                  <p className="text-xs text-muted-foreground">
                    by {review.profile?.name ?? review.profile?.email ?? "deleted account"} on{" "}
                    <Link href={`/products/${review.product.slug}`} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
                      {review.product.name}
                    </Link>
                  </p>
                  {review.status === "PENDING" && (
                    <div className="flex gap-2 pt-1">
                      <Button size="sm" disabled={busyId !== null} onClick={() => decide(review.id, "APPROVED")}>
                        {busyId === review.id ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
                        Approve
                      </Button>
                      <Button size="sm" variant="outline" disabled={busyId !== null} onClick={() => decide(review.id, "REJECTED")}>
                        <X className="size-4" aria-hidden="true" /> Reject
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
