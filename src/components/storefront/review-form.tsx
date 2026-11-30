"use client";

import * as React from "react";
import Link from "next/link";
import { Loader2, Star } from "lucide-react";
import { toast } from "sonner";

import { submitReview } from "@/actions/storefront/reviews";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * Review form (spec Section G): one review per profile per product, only
 * for delivered purchases — both checks enforced server-side.
 */
export function ReviewForm({ productId, signedIn }: { productId: string; signedIn: boolean }) {
  const [rating, setRating] = React.useState(5);
  const [hovered, setHovered] = React.useState(0);
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState(false);

  if (!signedIn) {
    return (
      <p className="rounded-card border border-dashed border-sand-deep bg-card p-5 text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">Sign in</Link> to review a rug you’ve had delivered.
      </p>
    );
  }

  if (done) {
    return (
      <p className="rounded-card border border-border/60 bg-card p-5 text-sm text-muted-foreground">
        Thank you — your review is in the moderation queue and will appear once approved.
      </p>
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await submitReview({ productId, rating, title, body });
      if (result.ok) {
        setDone(true);
      } else {
        toast.error(result.error);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-card border border-border/60 bg-card p-5" noValidate>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Your rating *</legend>
        <div className="flex gap-1" role="radiogroup" aria-label="Rating out of 5">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              aria-label={`${value} star${value > 1 ? "s" : ""}`}
              onMouseEnter={() => setHovered(value)}
              onMouseLeave={() => setHovered(0)}
              onClick={() => setRating(value)}
              className="rounded-md p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <Star
                className={cn("size-6 transition-colors", (hovered || rating) >= value ? "fill-terracotta text-terracotta" : "text-muted-foreground/50")}
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      </fieldset>
      <div className="space-y-2">
        <Label htmlFor="rv-title">Title (optional)</Label>
        <Input id="rv-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Soft, warm, beautifully made" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="rv-body">Your review *</Label>
        <Textarea id="rv-body" rows={4} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} required placeholder="How does it feel underfoot? How are the colours?" />
      </div>
      <Button type="submit" disabled={busy || body.trim().length < 10}>
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        Submit review
      </Button>
    </form>
  );
}
