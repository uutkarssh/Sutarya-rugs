import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle, RefreshCcw, Truck } from "lucide-react";

import { ProductGallery } from "@/components/storefront/product-gallery";
import { PurchasePanel } from "@/components/storefront/purchase-panel";
import { ProductCard } from "@/components/storefront/product-card";
import { SectionHeading } from "@/components/storefront/section-heading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { WishlistToggle } from "@/components/storefront/wishlist-toggle";
import { ReviewForm } from "@/components/storefront/review-form";
import { getWishlistState } from "@/actions/storefront/wishlist";
import { getSessionUser } from "@/lib/auth/session";
import { getProductBySlug, listCatalogProducts } from "@/lib/catalog-data";
import { getStoreSettings } from "@/lib/settings";
import { db, withDb } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { siteUrl } from "@/lib/site";

type Params = Promise<{ slug: string }>;

export const revalidate = 300;

export async function generateStaticParams() {
  const { getAllProductSlugs } = await import("@/lib/catalog-data");
  const slugs = await getAllProductSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  // notFound() here (before streaming) yields a true 404 status for unknown
  // product slugs — important for SEO (no soft-404s).
  if (!product) notFound();
  const description = product.seoDescription ?? product.shortDescription ?? undefined;
  return {
    title: product.seoTitle ?? product.name,
    description,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: {
      title: product.seoTitle ?? product.name,
      description,
      images: product.images[0] ? [{ url: product.images[0].url, alt: product.images[0].alt }] : undefined,
    },
  };
}

export default async function ProductPage({ params }: { params: Params }) {
  const { slug } = await params;
  const [product, settings, sessionUser] = await Promise.all([
    getProductBySlug(slug),
    getStoreSettings(),
    getSessionUser(),
  ]);
  if (!product || product.variants.length === 0) notFound();
  const wishlistedIds = await getWishlistState([product.id]);
  const wishlisted = wishlistedIds.includes(product.id);

  // Reviews: approved reviews always shown; submission open to verified
  // buyers (delivered order containing this product, no existing review).
  const reviews = await withDb("product.reviews", [], () =>
    db.review.findMany({
      where: { productId: product.id, status: "APPROVED" },
      orderBy: { createdAt: "desc" },
      include: { profile: { select: { name: true } } },
    }),
  );
  let canReview = false;
  let alreadyReviewed = false;
  if (sessionUser) {
    alreadyReviewed = await db.review.findUnique({
      where: { profileId_productId: { profileId: sessionUser.id, productId: product.id } },
      select: { id: true },
    }).then(Boolean);
    if (!alreadyReviewed) {
      canReview = await db.order.findFirst({
        where: {
          profileId: sessionUser.id,
          status: "DELIVERED",
          items: { some: { variant: { productId: product.id } } },
        },
        select: { id: true },
      }).then(Boolean);
    }
  }

  const related = (await listCatalogProducts(product.collection.slug))
    .filter((p) => p.slug !== product.slug)
    .slice(0, 4);

  const whatsappNumber = settings.store.whatsappNumber ?? process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? null;
  const whatsappHref =
    whatsappNumber && /^\d{10,15}$/.test(whatsappNumber)
      ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
          `Hello Sutarya Rugs! I'm interested in "${product.name}" — ${siteUrl}/products/${product.slug}`,
        )}`
      : null;

  const specs: [string, string][] = [
    ["Material", product.material ?? "—"],
    ["Weave", product.weaveLabel],
    ["Origin", product.origin ?? "—"],
    ["Colours", product.colors.length > 0 ? product.colors.join(", ") : "—"],
    [
      "Weight",
      product.weightGrams >= 1000 ? `${(product.weightGrams / 1000).toFixed(1)} kg` : product.weightGrams > 0 ? `${product.weightGrams} g` : "—",
    ],
  ];

  // JSON-LD: Product + BreadcrumbList (spec Section I — SEO).
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.shortDescription ?? product.description ?? undefined,
    image: product.images.map((i) => (i.url.startsWith("http") ? i.url : `${siteUrl}${i.url}`)),
    brand: { "@type": "Brand", name: "Sutarya Rugs" },
    material: product.material ?? undefined,
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "INR",
      lowPrice: (Math.min(...product.variants.map((v) => v.pricePaise)) / 100).toFixed(2),
      highPrice: (Math.max(...product.variants.map((v) => v.pricePaise)) / 100).toFixed(2),
      offerCount: product.variants.length,
      availability: product.variants.some((v) => v.stock > 0)
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
    },
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
      { "@type": "ListItem", position: 2, name: "Collections", item: `${siteUrl}/collections` },
      {
        "@type": "ListItem",
        position: 3,
        name: product.collection.name,
        item: `${siteUrl}/collections/${product.collection.slug}`,
      },
      { "@type": "ListItem", position: 4, name: product.name, item: `${siteUrl}/products/${product.slug}` },
    ],
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />

      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link href="/" className="flex min-h-11 items-center hover:underline underline-offset-4">Home</Link></li>
          <li aria-hidden="true">/</li>
          <li><Link href="/collections" className="flex min-h-11 items-center hover:underline underline-offset-4">Collections</Link></li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href={`/collections/${product.collection.slug}`} className="flex min-h-11 items-center hover:underline underline-offset-4">
              {product.collection.name}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-foreground">{product.name}</li>
        </ol>
      </nav>

      <div className="mt-6 grid gap-10 lg:grid-cols-2">
        <ProductGallery
          images={
            product.images.length > 0
              ? product.images
              : [{ url: "/brand/placeholder-tile.png", alt: `${product.name} (no image yet)` }]
          }
          productName={product.name}
        />

        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {product.isNew && <Badge variant="terracotta">New</Badge>}
              {product.isFeatured && <Badge variant="secondary">Featured</Badge>}
            </div>
            <h1 className="font-display text-title font-medium tracking-tight sm:text-display">{product.name}</h1>
            {product.shortDescription && (
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{product.shortDescription}</p>
            )}
          </div>

          <PurchasePanel
            productSlug={product.slug}
            productName={product.name}
            imageUrl={product.images[0]?.url ?? "/brand/placeholder-tile.png"}
            variants={product.variants.map((v) => ({
              sku: v.sku,
              label: v.label,
              pricePaise: v.pricePaise,
              compareAtPaise: v.compareAtPaise,
              stock: v.stock,
            }))}
          />

          <div className="flex items-start gap-3">
            {whatsappHref && (
              <Button asChild variant="outline" className="min-w-0 flex-1">
                <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="size-4" aria-hidden="true" />
                  Enquire on WhatsApp
                </a>
              </Button>
            )}
            <WishlistToggle
              productId={product.id}
              productName={product.name}
              initialWishlisted={wishlisted}
              signedIn={sessionUser !== null}
            />
          </div>

          <div className="grid gap-3 rounded-card border border-border/60 bg-card p-5 text-sm sm:grid-cols-2">
            <p className="flex items-start gap-2 text-muted-foreground">
              <Truck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Free shipping above {formatPaise(settings.shipping.freeThresholdPaise)} · dispatched in 3–5 working days
            </p>
            <p className="flex items-start gap-2 text-muted-foreground">
              <RefreshCcw className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              7-day returns on undamaged rugs
            </p>
          </div>
        </div>
      </div>

      {/* Description + specs */}
      <div className="mt-14 grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="description-heading" className="space-y-3">
          <h2 id="description-heading" className="font-display text-xl font-semibold">Description</h2>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{product.description ?? product.shortDescription}</p>
          {product.careInstructions && (
            <>
              <div className="h-px bg-border" />
              <h3 className="pt-2 text-sm font-semibold">Care instructions</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{product.careInstructions}</p>
            </>
          )}
        </section>

        <section aria-labelledby="specs-heading">
          <h2 id="specs-heading" className="mb-3 font-display text-xl font-semibold">Specifications</h2>
          <table className="w-full text-sm">
            <caption className="sr-only">Specifications of {product.name}</caption>
            <tbody>
              {specs.map(([label, value]) => (
                <tr key={label} className="border-b border-border/60 last:border-0">
                  <th scope="row" className="w-36 py-3 pr-4 text-left font-medium text-muted-foreground">
                    {label}
                  </th>
                  <td className="py-3">{value}</td>
                </tr>
              ))}
              <tr className="border-b border-border/60 last:border-0">
                <th scope="row" className="py-3 pr-4 text-left font-medium text-muted-foreground">Sizes</th>
                <td className="py-3">{product.variants.map((v) => v.label).join(" · ")}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      {/* Reviews */}
      <section aria-labelledby="reviews-heading" className="mt-14 grid gap-8 lg:grid-cols-2">
        <div>
          <h2 id="reviews-heading" className="font-display text-xl font-semibold">
            Reviews {reviews.length > 0 && <span className="text-sm font-normal text-muted-foreground">({reviews.length})</span>}
          </h2>
          {reviews.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No reviews yet — be the first once your rug arrives.</p>
          ) : (
            <ul className="mt-4 space-y-5">
              {reviews.map((review) => (
                <li key={review.id} className="rounded-card border border-border/60 bg-card p-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-terracotta" aria-label={`${review.rating} out of 5 stars`}>
                      {"★".repeat(review.rating)}
                      <span className="text-muted-foreground/40">{"★".repeat(5 - review.rating)}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {review.profile?.name ?? "Verified buyer"} · {new Date(review.createdAt).toLocaleDateString("en-IN")}
                    </span>
                  </div>
                  {review.title && <p className="mt-2 font-medium">{review.title}</p>}
                  {review.body && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{review.body}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h2 className="font-display text-xl font-semibold">Write a review</h2>
          <div className="mt-4">
            {alreadyReviewed ? (
              <p className="rounded-card border border-dashed border-sand-deep bg-card p-5 text-sm text-muted-foreground">
                You have already reviewed this product — thank you!
              </p>
            ) : canReview ? (
              <ReviewForm productId={product.id} signedIn />
            ) : (
              <p className="rounded-card border border-dashed border-sand-deep bg-card p-5 text-sm text-muted-foreground">
                Reviews open for buyers once their order is delivered. If you bought this rug as a guest, sign in with the
                email you used at checkout to unlock your review.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Related products */}
      {related.length > 0 && (
        <section aria-label="Related products" className="mt-16">
          <SectionHeading title="You may also like" description={`More from our ${product.collection.name} collection.`} />
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
