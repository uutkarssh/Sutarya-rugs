/**
 * Catalogue view layer.
 *
 * Pure functions that turn a list of products into (a) product-card data and
 * (b) filter facets with counts, then filter / sort / paginate them. The same
 * code drives the Phase 1 static preview (sample data) and the Phase 4
 * database-backed pages — only the data source changes.
 */

import type { WeaveType } from "@/lib/constants";
import { WEAVE_TYPE_LABELS } from "@/lib/constants";
import { SAMPLE_PRODUCTS, type SampleProduct } from "@/lib/sample-data";
import type { ProductCardData } from "@/components/storefront/product-card";

/** Everything the collection page needs for filtering, per product. */
export type CatalogProduct = ProductCardData & {
  collectionSlug: string;
  material: string;
  weaveType: WeaveType;
  colors: string[];
  /** e.g. ["3 x 5 ft", "5 x 8 ft"] or ["One size"] */
  sizes: string[];
  createdAt: string;
};

/** Price buckets for the price-range filter (paise). */
export const PRICE_BUCKETS = [
  { id: "u2000", label: "Under ₹2,000", min: 0, max: 200000 },
  { id: "2000-5000", label: "₹2,000 – ₹5,000", min: 200000, max: 500000 },
  { id: "5000-15000", label: "₹5,000 – ₹15,000", min: 500000, max: 1500000 },
  { id: "15000-25000", label: "₹15,000 – ₹25,000", min: 1500000, max: 2500000 },
  { id: "o25000", label: "Above ₹25,000", min: 2500000, max: Number.MAX_SAFE_INTEGER },
] as const;

export type CatalogFilters = {
  materials: string[];
  weaves: WeaveType[];
  colors: string[];
  sizes: string[];
  priceBucket: string | null;
  inStockOnly: boolean;
};

export const EMPTY_FILTERS: CatalogFilters = {
  materials: [],
  weaves: [],
  colors: [],
  sizes: [],
  priceBucket: null,
  inStockOnly: false,
};

export type CatalogSort = "featured" | "price-asc" | "price-desc" | "newest";

export function sampleProductToCatalog(p: SampleProduct, index: number): CatalogProduct {
  const active = p.variants.filter((v) => v.stock > 0);
  const priced = p.variants.slice().sort((a, b) => a.pricePaise - b.pricePaise);
  const cheapest = priced[0];
  const inStock = active.length > 0;
  const badge: CatalogProduct["badge"] = p.isNew
    ? "New"
    : p.weaveType === "HAND_KNOTTED" || p.weaveType === "HANDWOVEN"
      ? "Handwoven"
      : p.isFeatured
        ? "Bestseller"
        : undefined;
  return {
    name: p.name,
    slug: p.slug,
    collectionSlug: p.collectionSlug,
    meta: `${p.material} · ${WEAVE_TYPE_LABELS[p.weaveType]}`,
    imageUrl: p.images[0].file,
    imageAlt: p.images[0].alt,
    minPricePaise: cheapest.pricePaise,
    compareAtPaise: cheapest.compareAtPaise,
    inStock,
    defaultVariant: {
      sku: cheapest.sku,
      label: cheapest.label,
      pricePaise: cheapest.pricePaise,
    },
    badge,
    material: p.material,
    weaveType: p.weaveType,
    colors: p.colors,
    sizes: p.variants.length > 1 ? p.variants.map((v) => v.label) : ["One size"],
    createdAt: new Date(Date.UTC(2026, 0, 1 + index)).toISOString(),
  };
}

export function sampleCatalog(collectionSlug?: string): CatalogProduct[] {
  const list = collectionSlug ? SAMPLE_PRODUCTS.filter((p) => p.collectionSlug === collectionSlug) : SAMPLE_PRODUCTS;
  return list.map(sampleProductToCatalog);
}

/** Facet counts computed over products BEFORE the facet's own filter applies. */
export function buildFacets(products: CatalogProduct[]) {
  const count = (get: (p: CatalogProduct) => string[]) => {
    const map = new Map<string, number>();
    for (const p of products) {
      for (const value of new Set(get(p))) {
        map.set(value, (map.get(value) ?? 0) + 1);
      }
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([value, n]) => ({ value, count: n }));
  };

  return {
    materials: count((p) => [p.material]),
    weaves: count((p) => [p.weaveType]).map((w) => ({ ...w, label: WEAVE_TYPE_LABELS[w.value as WeaveType] ?? w.value })),
    colors: count((p) => p.colors),
    sizes: count((p) => p.sizes),
    prices: PRICE_BUCKETS.map((b) => ({
      value: b.id,
      label: b.label,
      count: products.filter((p) => p.minPricePaise >= b.min && p.minPricePaise < b.max).length,
    })),
  };
}

export function applyFilters(products: CatalogProduct[], filters: CatalogFilters): CatalogProduct[] {
  const bucket = filters.priceBucket ? PRICE_BUCKETS.find((b) => b.id === filters.priceBucket) : null;
  return products.filter((p) => {
    if (filters.materials.length > 0 && !filters.materials.includes(p.material)) return false;
    if (filters.weaves.length > 0 && !filters.weaves.includes(p.weaveType)) return false;
    if (filters.colors.length > 0 && !p.colors.some((c) => filters.colors.includes(c))) return false;
    if (filters.sizes.length > 0 && !p.sizes.some((s) => filters.sizes.includes(s))) return false;
    if (bucket && !(p.minPricePaise >= bucket.min && p.minPricePaise < bucket.max)) return false;
    if (filters.inStockOnly && !p.inStock) return false;
    return true;
  });
}

export function applySort(products: CatalogProduct[], sort: CatalogSort): CatalogProduct[] {
  const sorted = products.slice();
  switch (sort) {
    case "price-asc":
      sorted.sort((a, b) => a.minPricePaise - b.minPricePaise);
      break;
    case "price-desc":
      sorted.sort((a, b) => b.minPricePaise - a.minPricePaise);
      break;
    case "newest":
      sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      break;
    case "featured":
    default:
      sorted.sort((a, b) => Number(b.badge === "Bestseller") - Number(a.badge === "Bestseller"));
      break;
  }
  return sorted;
}

export const PAGE_SIZE = 12;

export function paginate<T>(items: T[], page: number): { items: T[]; page: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  return {
    items: items.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    page: safePage,
    totalPages,
  };
}

/** Parse URL search params into filters (unknown values dropped). */
export function filtersFromSearchParams(params: Record<string, string | string[] | undefined>): CatalogFilters & { sort: CatalogSort; page: number } {
  const arr = (key: string): string[] => {
    const raw = params[key];
    const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
    return list.flatMap((v) => v.split(",")).map((v) => v.trim()).filter(Boolean);
  };
  const one = (key: string): string | null => arr(key)[0] ?? null;

  const materials = arr("material");
  const colors = arr("color");
  const sizes = arr("size");
  const weaves = arr("weave").filter((w): w is WeaveType => (WEAVE_TYPE_LABELS as Record<string, string>)[w] !== undefined);
  const priceBucket = one("price");
  const sortRaw = one("sort");
  const sort: CatalogSort = sortRaw === "price-asc" || sortRaw === "price-desc" || sortRaw === "newest" ? sortRaw : "featured";
  const pageRaw = Number(one("page") ?? 1);

  return {
    materials,
    weaves,
    colors,
    sizes,
    priceBucket: priceBucket !== null && PRICE_BUCKETS.some((b) => b.id === priceBucket) ? priceBucket : null,
    inStockOnly: one("stock") === "in",
    sort,
    page: Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1,
  };
}

/** Serialize filters back to URLSearchParams (omits defaults for clean URLs). */
export function filtersToSearchParams(filters: CatalogFilters & { sort?: CatalogSort; page?: number }): URLSearchParams {
  const sp = new URLSearchParams();
  if (filters.materials.length) sp.set("material", filters.materials.join(","));
  if (filters.weaves.length) sp.set("weave", filters.weaves.join(","));
  if (filters.colors.length) sp.set("color", filters.colors.join(","));
  if (filters.sizes.length) sp.set("size", filters.sizes.join(","));
  if (filters.priceBucket) sp.set("price", filters.priceBucket);
  if (filters.inStockOnly) sp.set("stock", "in");
  if (filters.sort && filters.sort !== "featured") sp.set("sort", filters.sort);
  if (filters.page && filters.page > 1) sp.set("page", String(filters.page));
  return sp;
}
