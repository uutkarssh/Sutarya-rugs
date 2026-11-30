import "server-only";

import { cache } from "react";

import { db, withDb } from "@/lib/db";
import type { CatalogProduct } from "@/lib/catalog-view";
import { WEAVE_TYPE_LABELS } from "@/lib/constants";

/**
 * Catalogue data access (Phase 4): the storefront reads the same tables the
 * admin writes. Results map onto the same CatalogProduct shape the Phase 1
 * filter/sort/paginate layer already uses, so collection pages keep
 * URL-driven shareable filters with zero logic duplication.
 *
 * All queries are per-request cached; pages use ISR with on-demand
 * revalidation from admin actions (see actions/admin/*).
 */

const WEAVE_LABELS = WEAVE_TYPE_LABELS;

type CatalogRow = {
  name: string;
  slug: string;
  material: string | null;
  weaveType: keyof typeof WEAVE_LABELS;
  colors: string[];
  isFeatured: boolean;
  isNew: boolean;
  createdAt: Date;
  collection: { slug: string };
  variants: { sku: string; label: string; pricePaise: number; compareAtPaise: number | null; stock: number }[];
  images: { url: string; alt: string }[];
};

/** Shared mapper — also used by the wishlist page. */
export function mapToCatalog(p: CatalogRow): CatalogProduct {
  const cheapest = [...p.variants].sort((a, b) => a.pricePaise - b.pricePaise)[0];
  return {
    name: p.name,
    slug: p.slug,
    collectionSlug: p.collection.slug,
    meta: [p.material, WEAVE_LABELS[p.weaveType]].filter(Boolean).join(" · "),
    imageUrl: p.images[0]?.url ?? "/brand/placeholder-tile.png",
    imageAlt: p.images[0]?.alt || `${p.name} — Sutarya Rugs`,
    minPricePaise: cheapest.pricePaise,
    compareAtPaise: Math.max(...p.variants.map((v) => v.compareAtPaise ?? v.pricePaise)),
    inStock: p.variants.some((v) => v.stock > 0),
    defaultVariant: { sku: cheapest.sku, label: cheapest.label, pricePaise: cheapest.pricePaise },
    badge: p.isNew ? "New" : p.isFeatured ? "Bestseller" : undefined,
    material: p.material ?? "",
    weaveType: p.weaveType,
    colors: p.colors,
    sizes: p.variants.length > 1 ? p.variants.map((v) => v.label) : ["One size"],
    createdAt: p.createdAt.toISOString(),
  };
}

const CATALOG_SELECT = {
  name: true,
  slug: true,
  material: true,
  weaveType: true,
  colors: true,
  isFeatured: true,
  isNew: true,
  createdAt: true,
  collection: { select: { slug: true } },
  variants: { where: { isActive: true }, select: { sku: true, label: true, pricePaise: true, compareAtPaise: true, stock: true } },
  images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true, alt: true } },
} as const;

export type CollectionView = {
  id: string;
  name: string;
  slug: string;
  group: "RUGS" | "HANDICRAFTS";
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
};

export const getCollections = cache(async (): Promise<CollectionView[]> => {
  return withDb("catalog.collections", [], () =>
    db.collection.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true, slug: true, group: true, description: true, imageUrl: true, sortOrder: true },
    }),
  );
});

export const getCollectionBySlug = cache(async (slug: string): Promise<CollectionView | null> => {
  return withDb("catalog.collectionBySlug", null, () =>
    db.collection.findFirst({ where: { slug, isActive: true } }),
  );
});

/** Active products (with variants/images) mapped to the catalog view shape. */
export const listCatalogProducts = cache(async (collectionSlug?: string): Promise<CatalogProduct[]> => {
  const rows = await withDb("catalog.products", [], () =>
    db.product.findMany({
      where: {
        isActive: true,
        archivedAt: null,
        ...(collectionSlug ? { collection: { slug: collectionSlug } } : {}),
      },
      orderBy: { createdAt: "asc" },
      select: CATALOG_SELECT,
    }),
  );
  return rows.map(mapToCatalog);
});

export type ProductDetail = {
  id: string;
  name: string;
  slug: string;
  collection: { name: string; slug: string };
  shortDescription: string | null;
  description: string | null;
  material: string | null;
  weaveLabel: string;
  weaveType: string;
  origin: string | null;
  colors: string[];
  tags: string[];
  careInstructions: string | null;
  weightGrams: number;
  isFeatured: boolean;
  isNew: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  images: { url: string; alt: string }[];
  variants: {
    id: string;
    sku: string;
    label: string;
    widthCm: number;
    lengthCm: number;
    pricePaise: number;
    compareAtPaise: number | null;
    stock: number;
  }[];
};

export const getProductBySlug = cache(async (slug: string): Promise<ProductDetail | null> => {
  const p = await withDb("catalog.productBySlug", null, () =>
    db.product.findFirst({
      where: { slug, isActive: true, archivedAt: null },
      select: {
        id: true,
        name: true,
        slug: true,
        shortDescription: true,
        description: true,
        material: true,
        weaveType: true,
        origin: true,
        colors: true,
        tags: true,
        careInstructions: true,
        weightGrams: true,
        isFeatured: true,
        isNew: true,
        seoTitle: true,
        seoDescription: true,
        collection: { select: { name: true, slug: true } },
        images: { orderBy: { sortOrder: "asc" }, select: { url: true, alt: true } },
        variants: {
          where: { isActive: true },
          orderBy: { pricePaise: "asc" },
          select: { id: true, sku: true, label: true, widthCm: true, lengthCm: true, pricePaise: true, compareAtPaise: true, stock: true },
        },
      },
    }),
  );
  if (!p) return null;
  return { ...p, weaveLabel: WEAVE_LABELS[p.weaveType] };
});

/** Search across name, tags, material and collection (spec Section I). */
export const searchCatalog = cache(async (query: string): Promise<CatalogProduct[]> => {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const tokens = q.split(/\s+/);

  const rows = await withDb("catalog.search", [], () =>
    db.product.findMany({
      where: { isActive: true, archivedAt: null },
      orderBy: { createdAt: "asc" },
      select: {
        ...CATALOG_SELECT,
        tags: true,
        collection: { select: { slug: true, name: true } },
      },
    }),
  );

  return rows
    .filter((p) => {
      const haystack = [
        p.name,
        p.material ?? "",
        WEAVE_LABELS[p.weaveType],
        p.collection.name,
        p.collection.slug.replace(/-/g, " "),
        ...p.tags,
        ...p.colors,
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    })
    .map((p) => mapToCatalog(p));
});

export const getLatestBlogPosts = cache(async (take = 3) => {
  return withDb("catalog.latestBlogPosts", [], () =>
    db.blogPost.findMany({
      where: { published: true },
      orderBy: { publishedAt: "desc" },
      take,
      select: { title: true, slug: true, excerpt: true, coverImage: true, publishedAt: true },
    }),
  );
});

export const getAllProductSlugs = cache(async (): Promise<string[]> => {
  const rows = await withDb("catalog.productSlugs", [] as { slug: string }[], () =>
    db.product.findMany({ where: { isActive: true, archivedAt: null }, select: { slug: true } }),
  );
  return rows.map((r) => r.slug);
});
