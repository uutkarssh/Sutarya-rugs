import Image from "next/image";
import Link from "next/link";

import { AddToCartButton } from "@/components/storefront/add-to-cart-button";
import { Badge } from "@/components/ui/badge";
import { formatPaise } from "@/lib/money";
import { cn } from "@/lib/utils";

export type ProductCardData = {
  name: string;
  slug: string;
  /** One-line meta, e.g. "Wool · Hand-knotted" (material and weave). */
  meta: string;
  imageUrl: string;
  imageAlt: string;
  /** Cheapest active variant, used for the card price and quick-add. */
  minPricePaise: number;
  compareAtPaise: number | null;
  inStock: boolean;
  defaultVariant: {
    sku: string;
    label: string;
    pricePaise: number;
  };
  badge?: "Handwoven" | "New" | "Bestseller" | "Sale";
};

/**
 * Product card (spec Section E): image on a soft tinted panel, name (wraps to
 * two lines, clamped after that), one-line meta, price row and add button.
 *
 * Footer layout: price block and the add button sit in ONE flex row with a
 * gap — they are siblings in normal flow (never absolutely positioned), so
 * they cannot overlap at any viewport width from 320px up. Out-of-stock
 * cards are dimmed and show a disabled "Out of stock" button instead of the
 * quick-add.
 */
export function ProductCard({ product, priority = false }: { product: ProductCardData; priority?: boolean }) {
  return (
    <article
      className={cn(
        "group flex flex-col rounded-card border border-border/60 bg-card card-lift",
        !product.inStock && "opacity-60",
      )}
    >
      <Link
        href={`/products/${product.slug}`}
        className="block rounded-t-card outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2"
      >
        <div className="image-panel relative aspect-square overflow-hidden rounded-t-card">
          <Image
            src={product.imageUrl}
            alt={product.imageAlt}
            fill
            sizes="(max-width: 767px) 50vw, (max-width: 1023px) 33vw, 25vw"
            priority={priority}
            className="object-cover transition-opacity duration-200 group-hover:opacity-95"
          />
          {product.badge && (
            <Badge
              variant={product.badge === "Sale" ? "terracotta" : "default"}
              className="absolute top-3 left-3 shadow-sm"
            >
              {product.badge}
            </Badge>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-1 p-4">
        <Link
          href={`/products/${product.slug}`}
          className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <p className="line-clamp-2 min-h-10 font-display text-sm font-semibold sm:text-base">{product.name}</p>
          <p className="truncate text-xs text-muted-foreground">{product.meta}</p>
        </Link>

        <div className="mt-auto flex items-end justify-between gap-3 pt-2">
          <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-sm font-semibold sm:text-base">{formatPaise(product.minPricePaise)}</span>
            {product.compareAtPaise !== null && product.compareAtPaise > product.minPricePaise && (
              <span className="text-xs text-muted-foreground line-through">{formatPaise(product.compareAtPaise)}</span>
            )}
          </p>

          {product.inStock ? (
            <AddToCartButton
              disabled={false}
              line={{
                productSlug: product.slug,
                productName: product.name,
                variantSku: product.defaultVariant.sku,
                variantLabel: product.defaultVariant.label,
                imageUrl: product.imageUrl,
                pricePaise: product.defaultVariant.pricePaise,
              }}
              className="shrink-0"
            />
          ) : (
            <button
              type="button"
              disabled
              aria-disabled="true"
              aria-label={`${product.name} is out of stock`}
              className="shrink-0 cursor-not-allowed rounded-full border border-border bg-secondary/60 px-3 py-2.5 text-xs font-medium text-muted-foreground"
            >
              Out of stock
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
