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
 * Product card (spec Section E): image on a soft tinted panel, name, one-line
 * meta (material & weave), price, stock status, round black add button.
 * Out-of-stock cards are dimmed with a disabled button.
 */
export function ProductCard({ product, priority = false }: { product: ProductCardData; priority?: boolean }) {
  return (
    <article
      className={cn(
        "group relative rounded-card border border-border/60 bg-card card-lift",
        !product.inStock && "opacity-60",
      )}
    >
      <Link
        href={`/products/${product.slug}`}
        className="block rounded-card outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2"
        aria-label={`${product.name} — ${product.inStock ? "view product" : "out of stock"}`}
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
          {!product.inStock && (
            <span className="absolute inset-x-0 bottom-0 bg-ink/70 py-1.5 text-center text-xs font-medium tracking-wide text-primary-foreground">
              Out of stock
            </span>
          )}
        </div>
        <div className="space-y-1 p-4 pr-12">
          <h3 className="line-clamp-2 font-display text-sm font-semibold sm:text-base">{product.name}</h3>
          <p className="truncate text-xs text-muted-foreground">{product.meta}</p>
          <div className="flex items-baseline gap-2 pt-1">
            <span className="text-sm font-semibold sm:text-base">{formatPaise(product.minPricePaise)}</span>
            {product.compareAtPaise !== null && product.compareAtPaise > product.minPricePaise && (
              <span className="text-xs text-muted-foreground line-through">{formatPaise(product.compareAtPaise)}</span>
            )}
          </div>
        </div>
      </Link>

      <div className="absolute right-3 bottom-3">
        <AddToCartButton
          line={{
            productSlug: product.slug,
            productName: product.name,
            variantSku: product.defaultVariant.sku,
            variantLabel: product.defaultVariant.label,
            imageUrl: product.imageUrl,
            pricePaise: product.defaultVariant.pricePaise,
          }}
          disabled={!product.inStock}
          disabledReason="Out of stock"
        />
      </div>
    </article>
  );
}
