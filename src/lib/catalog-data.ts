import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { Query } from "node-appwrite";

import { withData } from "@/lib/appwrite/client";
import { findRow, getRow, listRows, T } from "@/lib/appwrite/tables";
import {
  mapBlogPost,
  mapCollection,
  mapImage,
  mapProduct,
  mapVariant,
  type BlogPost,
  type ProductImage,
  type ProductVariant,
} from "@/lib/appwrite/models";
import type { CatalogProduct } from "@/lib/catalog-view";
import { WEAVE_TYPE_LABELS } from "@/lib/constants";

/**
 * Catalogue data access (Appwrite port): the storefront reads the same
 * tables the admin writes. Results map onto the same CatalogProduct shape
 * the Phase 1 filter/sort/paginate layer already uses, so collection pages
 * keep URL-driven shareable filters with zero logic duplication.
 *
 * Prisma's nested includes become batched queries (Appwrite Query.equal
 * accepts arrays — IN semantics): products → variants + images + parent
 * collections in a fixed number of requests.
 *
 * All queries are per-request cached; pages use ISR with on-demand
 * revalidation from admin actions (see actions/admin/*).
 */

/** Cache tag — admin catalogue writes call revalidateTag("catalog"). */
export const CATALOG_CACHE_TAG = "catalog";

const WEAVE_LABELS = WEAVE_TYPE_LABELS;

/** A query list as built by the node-appwrite Query helpers. */
type QueryList = string[];

type CatalogRow = {
  name: string;
  slug: string;
  material: string | null;
  weaveType: keyof typeof WEAVE_LABELS;
  colors: string[];
  isFeatured: boolean;
  isNew: boolean;
  /** ISO string or Date — survives unstable_cache JSON round-trips. */
  createdAt: Date | string;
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
    createdAt: new Date(p.createdAt).toISOString(),
  };
}

export type CollectionView = {
  id: string;
  name: string;
  slug: string;
  group: "RUGS" | "HANDICRAFTS";
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
  seoTitle: string | null;
  seoDescription: string | null;
  seoNoindex: boolean;
  ogImage: string | null;
};

/** Fetch full products (variants + images + parent collection slug) in three batched queries. */
async function fetchProductsWithRelations(productQueries: QueryList): Promise<CatalogRow[]> {
  const products = (await listRows(T.products, productQueries)).map(mapProduct);
  if (products.length === 0) return [];
  const ids = products.map((p) => p.id);

  const [variantRows, imageRows, collectionRows] = await Promise.all([
    listRows(T.productVariants, [Query.equal("productId", ids), Query.equal("isActive", true)]),
    listRows(T.productImages, [Query.equal("productId", ids), Query.orderAsc("sortOrder")]),
    listRows(T.collections, []),
  ]);
  const variants = variantRows.map(mapVariant);
  const images = imageRows.map(mapImage);
  const collections = collectionRows.map(mapCollection);
  const collectionSlugById = new Map(collections.map((c) => [c.id, c.slug]));

  const variantsByProduct = new Map<string, ProductVariant[]>();
  for (const v of variants) {
    const list = variantsByProduct.get(v.productId) ?? [];
    list.push(v);
    variantsByProduct.set(v.productId, list);
  }
  const imagesByProduct = new Map<string, ProductImage[]>();
  for (const img of images) {
    const list = imagesByProduct.get(img.productId) ?? [];
    list.push(img);
    imagesByProduct.set(img.productId, list);
  }

  return products.map((p) => ({
    name: p.name,
    slug: p.slug,
    material: p.material,
    weaveType: p.weaveType,
    colors: p.colors,
    isFeatured: p.isFeatured,
    isNew: p.isNew,
    createdAt: p.createdAt,
    collection: { slug: collectionSlugById.get(p.collectionId) ?? "" },
    variants: (variantsByProduct.get(p.id) ?? []).map((v) => ({
      sku: v.sku,
      label: v.label,
      pricePaise: v.pricePaise,
      compareAtPaise: v.compareAtPaise,
      stock: v.stock,
    })),
    images: (imagesByProduct.get(p.id) ?? []).map((img) => ({ url: img.url, alt: img.alt })),
  }));
}

export const getCollections = cache(async (): Promise<CollectionView[]> =>
  unstable_cache(
    async () => {
      const rows = await withData("catalog.collections", [] as CollectionView[], async () =>
        (await listRows(T.collections, [Query.equal("isActive", true), Query.orderAsc("sortOrder")])).map(mapCollection),
      );
      return rows.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        group: c.group,
        description: c.description,
        imageUrl: c.imageUrl,
        sortOrder: c.sortOrder,
        seoTitle: c.seoTitle,
        seoDescription: c.seoDescription,
        seoNoindex: c.seoNoindex,
        ogImage: c.ogImage,
      }));
    },
    ["catalog-collections-v1"],
    { tags: [CATALOG_CACHE_TAG], revalidate: 300 },
  )(),
);

export const getCollectionBySlug = cache(async (slug: string): Promise<CollectionView | null> =>
  unstable_cache(
    async (s: string): Promise<CollectionView | null> => {
      const row = await withData("catalog.collectionBySlug", null, async () =>
        findRow(T.collections, [Query.equal("slug", s), Query.equal("isActive", true)]),
      );
      if (!row) return null;
      const c = mapCollection(row);
      return {
        id: c.id,
        name: c.name,
        slug: c.slug,
        group: c.group,
        description: c.description,
        imageUrl: c.imageUrl,
        sortOrder: c.sortOrder,
        seoTitle: c.seoTitle,
        seoDescription: c.seoDescription,
        seoNoindex: c.seoNoindex,
        ogImage: c.ogImage,
      };
    },
    ["catalog-collection-v1", slug],
    { tags: [CATALOG_CACHE_TAG], revalidate: 300 },
  )(slug),
);

export const listCatalogProducts = cache(async (collectionSlug?: string): Promise<CatalogProduct[]> =>
  unstable_cache(
    async (scope: string) => {
      const rows = await withData("catalog.products", [] as CatalogRow[], async () => {
        let collectionId: string | undefined;
        if (scope !== "all") {
          const collection = await findRow(T.collections, [Query.equal("slug", scope), Query.equal("isActive", true)]);
          if (!collection) return [];
          collectionId = collection.$id;
        }
        const queries: QueryList = [
          Query.equal("isActive", true),
          Query.isNull("archivedAt"),
          Query.orderAsc("$createdAt"),
        ];
        if (collectionId) queries.push(Query.equal("collectionId", collectionId));
        return fetchProductsWithRelations(queries);
      });
      return rows.map(mapToCatalog);
    },
    ["catalog-products-v1", collectionSlug ?? "all"],
    { tags: [CATALOG_CACHE_TAG], revalidate: 300 },
  )(collectionSlug ?? "all"),
);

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
  seoNoindex: boolean;
  ogImage: string | null;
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

export const getProductBySlug = cache(async (slug: string): Promise<ProductDetail | null> =>
  unstable_cache(
    async (s: string): Promise<ProductDetail | null> =>
      withData("catalog.productBySlug", null, async () => {
        const raw = await findRow(T.products, [Query.equal("slug", s), Query.equal("isActive", true), Query.isNull("archivedAt")]);
        if (!raw) return null;
        const p = mapProduct(raw);

        const [collectionRow, variantRows, imageRows] = await Promise.all([
          getRow(T.collections, p.collectionId),
          listRows(T.productVariants, [
            Query.equal("productId", p.id),
            Query.equal("isActive", true),
            Query.orderAsc("pricePaise"),
          ]),
          listRows(T.productImages, [Query.equal("productId", p.id), Query.orderAsc("sortOrder")]),
        ]);
        const collection = collectionRow ? mapCollection(collectionRow) : null;
        const variants = variantRows.map(mapVariant);
        const images = imageRows.map(mapImage);

        return {
          id: p.id,
          name: p.name,
          slug: p.slug,
          collection: { name: collection?.name ?? "", slug: collection?.slug ?? "" },
          shortDescription: p.shortDescription,
          description: p.description,
          material: p.material,
          weaveLabel: WEAVE_LABELS[p.weaveType],
          weaveType: p.weaveType,
          origin: p.origin,
          colors: p.colors,
          tags: p.tags,
          careInstructions: p.careInstructions,
          weightGrams: p.weightGrams,
          isFeatured: p.isFeatured,
          isNew: p.isNew,
          seoTitle: p.seoTitle,
          seoDescription: p.seoDescription,
          seoNoindex: p.seoNoindex,
          ogImage: p.ogImage,
          images: images.map((img) => ({ url: img.url, alt: img.alt })),
          variants: variants.map((v) => ({
            id: v.id,
            sku: v.sku,
            label: v.label,
            widthCm: v.widthCm,
            lengthCm: v.lengthCm,
            pricePaise: v.pricePaise,
            compareAtPaise: v.compareAtPaise,
            stock: v.stock,
          })),
        } satisfies ProductDetail;
      }),
    ["catalog-product-v1", slug],
    { tags: [CATALOG_CACHE_TAG], revalidate: 300 },
  )(slug),
);

/** Search across name, tags, material and collection (spec Section I). */
export const searchCatalog = cache(async (query: string): Promise<CatalogProduct[]> => {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  return unstable_cache(
    async (qq: string) => {
      const tokens = qq.split(/\s+/);
      const rows = await withData("catalog.search", [] as (CatalogRow & { tags: string[]; collectionName: string })[], async () => {
        const products = (await listRows(T.products, [Query.equal("isActive", true), Query.isNull("archivedAt"), Query.orderAsc("$createdAt")])).map(mapProduct);
        if (products.length === 0) return [];
        const ids = products.map((p) => p.id);

        const [variantRows, imageRows, collectionRows] = await Promise.all([
          listRows(T.productVariants, [Query.equal("productId", ids), Query.equal("isActive", true)]),
          listRows(T.productImages, [Query.equal("productId", ids), Query.orderAsc("sortOrder")]),
          listRows(T.collections, []),
        ]);
        const variants = variantRows.map(mapVariant);
        const images = imageRows.map(mapImage);
        const collections = collectionRows.map(mapCollection);
        const collectionById = new Map(collections.map((c) => [c.id, c]));

        const variantsByProduct = new Map<string, ProductVariant[]>();
        for (const v of variants) {
          const list = variantsByProduct.get(v.productId) ?? [];
          list.push(v);
          variantsByProduct.set(v.productId, list);
        }
        const imagesByProduct = new Map<string, ProductImage[]>();
        for (const img of images) {
          const list = imagesByProduct.get(img.productId) ?? [];
          list.push(img);
          imagesByProduct.set(img.productId, list);
        }

        return products.map((p) => {
          const collection = collectionById.get(p.collectionId);
          return {
            name: p.name,
            slug: p.slug,
            material: p.material,
            weaveType: p.weaveType,
            colors: p.colors,
            tags: p.tags,
            isFeatured: p.isFeatured,
            isNew: p.isNew,
            createdAt: p.createdAt.toISOString(),
            collection: { slug: collection?.slug ?? "", name: collection?.name ?? "" },
            collectionName: collection?.name ?? "",
            variants: (variantsByProduct.get(p.id) ?? []).map((v) => ({
              sku: v.sku,
              label: v.label,
              pricePaise: v.pricePaise,
              compareAtPaise: v.compareAtPaise,
              stock: v.stock,
            })),
            images: (imagesByProduct.get(p.id) ?? []).map((img) => ({ url: img.url, alt: img.alt })),
          };
        });
      });

      return rows
        .filter((p) => {
          const haystack = [
            p.name,
            p.material ?? "",
            WEAVE_LABELS[p.weaveType],
            p.collectionName,
            p.collection.slug.replace(/-/g, " "),
            ...p.tags,
            ...p.colors,
          ]
            .join(" ")
            .toLowerCase();
          return tokens.every((token) => haystack.includes(token));
        })
        .map((p) => mapToCatalog(p));
    },
    ["catalog-search-v1", q],
    { tags: [CATALOG_CACHE_TAG], revalidate: 300 },
  )(q);
});

export const getLatestBlogPosts = cache(async (take = 3): Promise<BlogPost[]> => {
  return withData("catalog.latestBlogPosts", [] as BlogPost[], async () =>
    (
      await listRows(T.blogPosts, [Query.equal("published", true), Query.orderDesc("publishedAt"), Query.limit(take)], {
        all: false,
      })
    ).map(mapBlogPost),
  );
});

export const getAllProductSlugs = cache(async (): Promise<string[]> => {
  const rows = await withData(
    "catalog.productSlugs",
    [] as string[],
    async () => {
      const products = (await listRows(T.products, [Query.equal("isActive", true), Query.isNull("archivedAt")])).map(mapProduct);
      return products.map((p) => p.slug);
    },
  );
  return rows;
});

export type { BlogPost };
