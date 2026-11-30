import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CollectionToolbar } from "@/components/storefront/collection-toolbar";
import { Pagination } from "@/components/storefront/pagination";
import { ProductCard } from "@/components/storefront/product-card";
import { FilterPanel } from "@/components/storefront/filter-panel";
import {
  applyFilters,
  applySort,
  buildFacets,
  filtersFromSearchParams,
  paginate,
  sampleCatalog,
} from "@/lib/catalog-view";
import { COLLECTION_SEEDS } from "@/lib/constants";

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export function generateStaticParams() {
  return COLLECTION_SEEDS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const collection = COLLECTION_SEEDS.find((c) => c.slug === slug);
  if (!collection) return { title: "Collection not found" };
  return {
    title: collection.name,
    description: collection.description,
    alternates: { canonical: `/collections/${collection.slug}` },
  };
}

export default async function CollectionPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const collection = COLLECTION_SEEDS.find((c) => c.slug === slug);
  if (!collection) notFound();

  const all = sampleCatalog(collection.slug);
  const facets = buildFacets(all);
  const state = filtersFromSearchParams(sp);
  const filtered = applyFilters(all, state);
  const sorted = applySort(filtered, state.sort);
  const { items, page, totalPages } = paginate(sorted, state.page);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      {/* Heading + description (spec: big light heading, short description) */}
      <header className="max-w-2xl space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta">
          {collection.group === "RUGS" ? "Rugs" : "Handicrafts"}
        </p>
        <h1 className="font-display text-display font-medium tracking-tight">{collection.name}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{collection.description}</p>
      </header>

      <div className="mt-8 flex gap-8">
        {/* Desktop: persistent left filter sidebar */}
        <aside aria-label="Product filters" className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-28 max-h-[calc(100vh-8rem)] overflow-y-auto rounded-card border border-border/60 bg-card p-5">
            <FilterPanel
              basePath={`/collections/${collection.slug}`}
              facets={facets}
              currentParams={sp}
              resultCount={filtered.length}
            />
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <CollectionToolbar
            basePath={`/collections/${collection.slug}`}
            facets={facets}
            currentParams={sp}
            resultCount={filtered.length}
          />

          {items.length > 0 ? (
            <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {items.map((p, i) => (
                <ProductCard key={p.slug} product={p} priority={i < 4} />
              ))}
            </div>
          ) : (
            <div className="mt-6 rounded-card border border-dashed border-sand-deep bg-card p-12 text-center">
              <p className="font-display text-lg font-semibold">No products match these filters</p>
              <p className="mt-2 text-sm text-muted-foreground">
                Try removing a filter or two — or browse the full collection.
              </p>
              <Link
                href={`/collections/${collection.slug}`}
                className="mt-4 inline-block text-sm font-medium text-terracotta underline-offset-4 hover:underline"
              >
                Clear all filters
              </Link>
            </div>
          )}

          <Pagination
            basePath={`/collections/${collection.slug}`}
            page={page}
            totalPages={totalPages}
            searchParams={sp}
          />
        </div>
      </div>
    </div>
  );
}
