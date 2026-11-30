import type { Metadata } from "next";
import Link from "next/link";

import { ProductCard } from "@/components/storefront/product-card";
import { SearchBox } from "@/components/storefront/search-box";
import { sampleCatalog } from "@/lib/catalog-view";

export const metadata: Metadata = {
  title: "Search",
  description: "Search handwoven rugs, kilims, jute rugs and handicrafts at Sutarya Rugs.",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function searchProducts(query: string) {
  const q = query.toLowerCase();
  return sampleCatalog().filter((p) => {
    const haystack = [p.name, p.meta, p.material, p.collectionSlug.replace(/-/g, " "), ...p.colors].join(" ").toLowerCase();
    return q.split(/\s+/).every((token) => haystack.includes(token));
  });
}

export default async function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const raw = sp.q;
  const query = (Array.isArray(raw) ? raw[0] : raw ?? "").trim();
  const results = query.length >= 2 ? searchProducts(query) : [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      <h1 className="font-display text-title font-medium tracking-tight sm:text-display">Search</h1>
      <div className="mt-6 max-w-xl">
        <SearchBox initialQuery={query} autoFocus />
      </div>

      {query.length >= 2 ? (
        results.length > 0 ? (
          <div className="mt-8">
            <p className="text-sm text-muted-foreground" role="status">
              {results.length} {results.length === 1 ? "result" : "results"} for “{query}”
            </p>
            <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {results.map((p, i) => (
                <ProductCard key={p.slug} product={p} priority={i < 4} />
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-10 rounded-card border border-dashed border-sand-deep bg-card p-12 text-center">
            <p className="font-display text-lg font-semibold">No results for “{query}”</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Check the spelling, try a material like “jute” or “wool”, or browse all collections.
            </p>
            <Link href="/collections" className="mt-4 inline-block text-sm font-medium text-terracotta underline-offset-4 hover:underline">
              Browse collections
            </Link>
          </div>
        )
      ) : (
        <div className="mt-10 rounded-card border border-dashed border-sand-deep bg-card p-12 text-center">
          <p className="font-display text-lg font-semibold">What are you looking for?</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Search by product, material (wool, jute, kilim), colour or collection.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {["wool rug", "jute", "kilim", "brass", "kids"].map((term) => (
              <Link
                key={term}
                href={`/search?q=${encodeURIComponent(term)}`}
                className="rounded-full border border-border bg-card px-4 py-2 text-sm transition-colors hover:border-ink/30"
              >
                {term}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
