import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";

import { CollectionToolbar } from "@/components/storefront/collection-toolbar";
import { Pagination } from "@/components/storefront/pagination";
import { ProductGrid } from "./product-grid";
import { FilterPanel } from "@/components/storefront/filter-panel";
import { getCollectionBySlug, listCatalogProducts } from "@/lib/catalog-data";
import { findRedirectedSlug } from "@/lib/slug-redirects";
import { siteUrl } from "@/lib/site";
import {
  applyFilters,
  applySort,
  buildFacets,
  filtersFromSearchParams,
  paginate,
} from "@/lib/catalog-view";

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const collection = await getCollectionBySlug(slug);
  // notFound() in generateMetadata runs BEFORE streaming starts, so unknown
  // slugs return a real 404 status (not a streamed soft-404). A known OLD
  // slug gets a permanent redirect.
  if (!collection) {
    const redirected = await findRedirectedSlug(slug, "COLLECTION");
    if (redirected) permanentRedirect(`/collections/${redirected}`);
    notFound();
  }
  const title = collection.seoTitle ?? `${collection.name} — Handwoven in Bhadohi`;
  const description =
    collection.seoDescription ??
    collection.description ??
    `Handwoven ${collection.name.toLowerCase()} from weaver families in Bhadohi, Uttar Pradesh. Free shipping across India.`;
  return {
    title,
    description,
    // Canonical ignores sort/filter/pagination params — filtered and sorted
    // duplicates all point at the clean collection URL (Fix request 2 §6.3).
    alternates: { canonical: `/collections/${collection.slug}` },
    robots: collection.seoNoindex ? { index: false, follow: true } : undefined,
    openGraph: {
      title,
      description,
      images: collection.ogImage
        ? [{ url: collection.ogImage, alt: collection.name }]
        : collection.imageUrl
          ? [{ url: collection.imageUrl, alt: collection.name }]
          : undefined,
    },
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
  const collection = await getCollectionBySlug(slug);
  if (!collection) {
    const redirected = await findRedirectedSlug(slug, "COLLECTION");
    if (redirected) permanentRedirect(`/collections/${redirected}`);
    notFound();
  }

  const all = await listCatalogProducts(collection.slug);
  const facets = buildFacets(all);
  const state = filtersFromSearchParams(sp);
  const filtered = applyFilters(all, state);
  const sorted = applySort(filtered, state.sort);
  const { items, page, totalPages } = paginate(sorted, state.page);

  // BreadcrumbList structured data (Fix request 2 §6.2).
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
      { "@type": "ListItem", position: 2, name: "Collections", item: `${siteUrl}/collections` },
      {
        "@type": "ListItem",
        position: 3,
        name: collection.name,
        item: `${siteUrl}/collections/${collection.slug}`,
      },
    ],
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />

      {/* Visible breadcrumb (matches the JSON-LD) */}
      <nav aria-label="Breadcrumb" className="mb-4 text-xs text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link href="/" className="flex min-h-11 items-center hover:underline underline-offset-4">Home</Link></li>
          <li aria-hidden="true">/</li>
          <li><Link href="/collections" className="flex min-h-11 items-center hover:underline underline-offset-4">Collections</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-foreground">{collection.name}</li>
        </ol>
      </nav>

      {/* Heading + description (spec: big light heading, short description) */}
      <header className="max-w-2xl space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta-deep">
          {collection.group === "RUGS" ? "Rugs" : "Handicrafts"}
        </p>
        <h1 className="font-display text-display font-medium tracking-tight">{collection.name}</h1>
        {collection.description && (
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{collection.description}</p>
        )}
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

          <ProductGrid products={items} />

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
