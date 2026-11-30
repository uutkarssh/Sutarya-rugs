import type { Metadata } from "next";
import Link from "next/link";

import { db } from "@/lib/db";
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

  const items = await db.wishlistItem.findMany({
    where: { profileId: user.id, product: { isActive: true, archivedAt: null } },
    orderBy: { createdAt: "desc" },
    include: {
      product: {
        include: {
          collection: { select: { slug: true } },
          variants: { where: { isActive: true }, select: { sku: true, label: true, pricePaise: true, compareAtPaise: true, stock: true } },
          images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true, alt: true } },
        },
      },
    },
  });

  const cards = items.map((i) => mapToCatalog(i.product));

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
