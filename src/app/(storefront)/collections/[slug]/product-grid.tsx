import { Suspense } from "react";
import Link from "next/link";

import { ProductCard } from "@/components/storefront/product-card";
import { Skeleton } from "@/components/ui/skeleton";
import type { CatalogProduct } from "@/lib/catalog-view";

/**
 * Grid with skeleton loaders. The grid streams inside Suspense while the
 * page shell (heading, notFound checks) renders first — so unknown slugs
 * still produce a true 404 status, and slow catalogue queries show
 * skeletons instead of a blank page.
 */
async function Grid({ products }: { products: CatalogProduct[] }) {
  if (products.length === 0) {
    return (
      <div className="mt-6 rounded-card border border-dashed border-sand-deep bg-card p-12 text-center">
        <p className="font-display text-lg font-semibold">No products match these filters</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Try removing a filter or two — or browse the full collection.
        </p>
        <Link
          href="/collections"
          className="mt-4 inline-block text-sm font-medium text-terracotta underline-offset-4 hover:underline"
        >
          Browse all collections
        </Link>
      </div>
    );
  }
  return (
    <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
      {products.map((p, i) => (
        <ProductCard key={p.slug} product={p} priority={i < 4} />
      ))}
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4" aria-busy="true" aria-label="Loading products">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="rounded-card border border-border/60 bg-card">
          <Skeleton className="aspect-square rounded-t-card" />
          <div className="space-y-2 p-4">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProductGrid({ products }: { products: CatalogProduct[] }) {
  return (
    <Suspense fallback={<GridSkeleton />}>
      <Grid products={products} />
    </Suspense>
  );
}
