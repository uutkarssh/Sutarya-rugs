"use client";

import * as React from "react";
import { Heart } from "lucide-react";
import { toast } from "sonner";

import { toggleWishlist } from "@/actions/storefront/wishlist";
import { cn } from "@/lib/utils";

/**
 * Wishlist heart on the product page. Signed-in users toggle instantly;
 * guests are pointed to sign in (the wishlist needs an account by design).
 */
export function WishlistToggle({
  productId,
  productName,
  initialWishlisted,
  signedIn,
}: {
  productId: string;
  productName: string;
  initialWishlisted: boolean;
  signedIn: boolean;
}) {
  const [wishlisted, setWishlisted] = React.useState(initialWishlisted);
  const [busy, setBusy] = React.useState(false);

  if (!signedIn) {
    return (
      <a
        href="/login?next=/wishlist"
        className="flex size-12 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:text-terracotta outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        aria-label={`Sign in to add ${productName} to your wishlist`}
      >
        <Heart className="size-5" aria-hidden="true" />
      </a>
    );
  }

  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={wishlisted}
      aria-label={wishlisted ? `Remove ${productName} from wishlist` : `Add ${productName} to wishlist`}
      onClick={async () => {
        setBusy(true);
        try {
          const result = await toggleWishlist({ productId });
          if (result.ok) {
            setWishlisted(result.wishlisted);
            toast.success(result.wishlisted ? "Saved to wishlist" : "Removed from wishlist");
          } else {
            toast.error(result.error);
          }
        } finally {
          setBusy(false);
        }
      }}
      className="flex size-12 items-center justify-center rounded-lg border border-border bg-card transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50"
    >
      <Heart
        className={cn("size-5", wishlisted ? "fill-terracotta text-terracotta" : "text-muted-foreground")}
        aria-hidden="true"
      />
    </button>
  );
}
