import type { Metadata } from "next";
import Link from "next/link";
import { Query } from "node-appwrite";

import { listRows, T } from "@/lib/appwrite/tables";
import { mapCollection, mapImage, mapProduct, mapVariant } from "@/lib/appwrite/models";
import { getSessionUser } from "@/lib/auth/session";
import { ProductCard } from "@/components/storefront/product-card";
import { Button } from "@/components/ui/button";
import { mapToCatalog } from "@/lib/catalog-data";

export const metadata: Metadata = {
  title: "Wishlist",
  robots: { index: false },
};

export default async function WishlistPage() {
  const user = await getSessionUser();

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center sm:px-6">
        <h1 className="font-display text-title font-medium tracking-tight">Your wishlist</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Sign in to keep a wishlist across devices.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button asChild>
            <Link href="/login?next=/wishlist">Sign in</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/signup">Create account</Link>
          </Button>
        </div>
      </div>
    );
  }

  const wishlistRows = await listRows(T.wishlistItems, [
    Query.equal("profileId", user.id),
    Query.orderDesc("$createdAt"),
  ]);
  if (wishlistRows.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
        <h1 className="font-display text-title font-medium tracking-tight sm:text-display">Your wishlist</h1>
        <div className="mt-8 rounded-card border border-dashed border-sand-deep bg-card p-12 text-center">
          <p className="font-display text-lg font-semibold">Nothing saved yet</p>
          <p className="mt-2 text-sm text-muted-foreground">Tap the heart on any product to keep it here.</p>
          <Button asChild className="mt-6">
            <Link href="/collections">Browse collections</Link>
          </Button>
        </div>
      </div>
    );
  }

  const productIds = wishlistRows.map((r) => r.productId as string);
  const [productRows, variantRows, imageRows, collectionRows] = await Promise.all([
    listRows(T.products, [Query.equal("isActive", true), Query.isNull("archivedAt")]),
    listRows(T.productVariants, [Query.equal("productId", productIds), Query.equal("isActive", true)]),
    listRows(T.productImages, [Query.equal("productId", productIds), Query.orderAsc("sortOrder")]),
    listRows(T.collections, []),
  ]);
  const products = productRows.map(mapProduct).filter((p) => productIds.includes(p.id));
  const variants = variantRows.map(mapVariant);
  const images = imageRows.map(mapImage);
  const collectionSlugById = new Map(collectionRows.map(mapCollection).map((c) => [c.id, c.slug]));

  // Keep the wishlist ordering (newest first).
  const cards = productIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .map((p) => {
      const primary = images.find((img) => img.productId === p.id);
      const vs = variants.filter((v) => v.productId === p.id);
      return mapToCatalog({
        name: p.name,
        slug: p.slug,
        material: p.material,
        weaveType: p.weaveType,
        colors: p.colors,
        isFeatured: p.isFeatured,
        isNew: p.isNew,
        createdAt: p.createdAt,
        collection: { slug: collectionSlugById.get(p.collectionId) ?? "" },
        variants: vs.map((v) => ({ sku: v.sku, label: v.label, pricePaise: v.pricePaise, compareAtPaise: v.compareAtPaise, stock: v.stock })),
        images: primary ? [{ url: primary.url, alt: primary.alt }] : [],
      });
    });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      <h1 className="font-display text-title font-medium tracking-tight sm:text-display">Your wishlist</h1>
      {cards.length === 0 ? (
        <div className="mt-8 rounded-card border border-dashed border-sand-deep bg-card p-12 text-center">
          <p className="font-display text-lg font-semibold">Nothing saved yet</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Tap the heart on any product to keep it here.
          </p>
          <Button asChild className="mt-6">
            <Link href="/collections">Browse collections</Link>
          </Button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {cards.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
