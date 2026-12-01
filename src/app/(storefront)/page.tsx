import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Leaf, RefreshCcw, ShieldCheck, Truck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CollectionTile } from "@/components/storefront/collection-tile";
import { ProductCard } from "@/components/storefront/product-card";
import { SectionHeading } from "@/components/storefront/section-heading";
import { getCollections, getLatestBlogPosts, listCatalogProducts } from "@/lib/catalog-data";
import { getStoreSettings } from "@/lib/settings";
import { SITE_NAME } from "@/lib/constants";
import { siteUrl } from "@/lib/site";

// ISR: catalogue pages regenerate on admin changes (revalidatePath) and at
// most every 5 minutes on a timer.
export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  return {
    // Exact requested home title; absolute so the template never appends.
    title: { absolute: "Sutarya Rugs | Handwoven Rugs & Handicrafts from Bhadohi" },
    description:
      "Sutarya Rugs is a handwoven rug and handicraft brand based in Bhadohi, Uttar Pradesh, India. Hand-knotted rugs, kilims and jute weaves from weaver families — free shipping across India.",
    alternates: {
      canonical: "/",
      // hreflang en-IN + x-default (page-level alternates replace the
      // layout's, so they are restated here).
      languages: {
        "en-IN": siteUrl,
        "x-default": siteUrl,
      },
    },
    openGraph: {
      title: "Sutarya Rugs | Handwoven Rugs & Handicrafts from Bhadohi",
      description: "Handwoven rugs, kilims and handicrafts from weaver families in Bhadohi, Uttar Pradesh.",
      url: "/",
    },
  };
}

export default async function HomePage() {
  const [collections, allProducts, posts, settings] = await Promise.all([
    getCollections(),
    listCatalogProducts(),
    getLatestBlogPosts(3),
    getStoreSettings(),
  ]);

  const featured = allProducts.filter((p) => p.badge === "Bestseller" || p.badge === "Handwoven").slice(0, 4);
  const featuredFallback = featured.length >= 4 ? featured : allProducts.slice(0, 4);
  const newArrivals = [...allProducts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);

  // Structured data (Fix request 2 §6.2): Organization + LocalBusiness/Store
  // + WebSite, all admin-configurable via settings (contact, socials).
  const storeData = {
    "@context": "https://schema.org",
    "@type": "Store",
    "@id": `${siteUrl}#store`,
    name: SITE_NAME,
    alternateName: "Sutarya Rugs Bhadohi",
    url: siteUrl,
    logo: `${siteUrl}/brand/og-default.png`,
    image: [`${siteUrl}/craft/workshop-weavers.jpg`, `${siteUrl}/craft/hands-weaving.jpg`],
    description: "Handwoven rugs, kilims, jute rugs and handicrafts from weaver families in Bhadohi, Uttar Pradesh, India.",
    address: {
      "@type": "PostalAddress",
      addressLocality: "Bhadohi",
      addressRegion: "Uttar Pradesh",
      addressCountry: "IN",
    },
    areaServed: { "@type": "Country", name: "India" },
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer service",
      email: settings.store.email,
      telephone: settings.store.phone,
      availableLanguage: ["en", "hi"],
    },
    sameAs: settings.social.sameAs.filter((u) => /^https:\/\//.test(u)),
  };
  const websiteData = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${siteUrl}#website`,
    name: "Sutarya Rugs",
    alternateName: "Sutarya Rugs Bhadohi",
    url: siteUrl,
    publisher: { "@id": `${siteUrl}#store` },
  };

  return (
    <>
      <script
        type="application/ld+json"
        // Static, server-generated JSON-LD — no user input.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(storeData) }}
      />
      <script
        type="application/ld+json"
        // Static, server-generated JSON-LD — no user input.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteData) }}
      />

      {/* Hero */}
      <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:pt-14">
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <div className="space-y-6">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta-deep">
              Bhadohi · Uttar Pradesh
            </p>
            <h1 className="font-display text-hero font-medium leading-[1.05] tracking-tight">
              Sutarya Rugs — woven by hand, the slow way.
            </h1>
            <p className="max-w-md text-base leading-relaxed text-muted-foreground">
              Hand-knotted rugs, kilims and jute weaves from weaver families of the Bhadohi
              carpet belt — made to live on your floor for decades.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/collections">
                  Shop the collections <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/custom-order">Request a custom rug</Link>
              </Button>
            </div>
          </div>
          <div className="image-panel relative aspect-[16/10] overflow-hidden rounded-card border border-border/60">
            <Image
              src="/craft/workshop-weavers.jpg"
              alt="Two weavers at wooden looms in a sunlit Bhadohi weaving workshop"
              fill
              priority
              sizes="(max-width: 1023px) 100vw, 50vw"
              className="object-cover"
            />
          </div>
        </div>
      </section>

      {/* Collections */}
      <section aria-label="Shop by collection" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:pt-24">
        <SectionHeading
          title="Shop by collection"
          description="Curated collections — rugs of every weave, and handicrafts from the same artisan network."
        />
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {collections.slice(0, 5).map((c, i) => (
            <CollectionTile
              key={c.slug}
              collection={{ ...c, group: c.group }}
              imageUrl={c.imageUrl ?? undefined}
              priority={i < 2}
            />
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {collections.slice(5, 9).map((c) => (
            <CollectionTile key={c.slug} collection={{ ...c, group: c.group }} imageUrl={c.imageUrl ?? undefined} />
          ))}
          <Link
            href="/collections"
            className="flex aspect-square flex-col items-center justify-center gap-2 rounded-card border border-dashed border-sand-deep text-sm font-medium text-muted-foreground transition-colors hover:border-terracotta hover:text-terracotta outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            View all collections
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* Featured */}
      <section aria-label="Featured pieces" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:pt-24">
        <div className="flex items-end justify-between gap-4">
          <SectionHeading title="Featured pieces" description="Hand-picked by our weavers this season." />
          <Link href="/collections" className="hidden shrink-0 text-sm font-medium underline-offset-4 hover:underline sm:block">
            View all
          </Link>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {featuredFallback.map((p, i) => (
            <ProductCard key={p.slug} product={p} priority={i < 2} />
          ))}
        </div>
      </section>

      {/* Craftsmanship */}
      <section aria-label="Our craftsmanship" className="mx-auto mt-16 max-w-7xl px-4 sm:px-6 lg:mt-24">
        <div className="grid items-center gap-8 rounded-card border border-border/60 bg-card p-6 sm:p-10 lg:grid-cols-2">
          <div className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta-deep">Made in Bhadohi</p>
            <h2 className="font-display text-title font-medium tracking-tight">
              A weaving town, five generations deep.
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Bhadohi has woven carpets for over a century. Our rugs are knotted and woven on
              looms in weaver homes around the town — never in a factory line. A single
              hand-knotted 8 × 10 ft rug can take a family of weavers four to six weeks.
            </p>
            <Button asChild variant="outline">
              <Link href="/pages/craftsmanship">Read our craftsmanship story</Link>
            </Button>
          </div>
          <div className="image-panel relative aspect-[4/3] overflow-hidden rounded-card">
            <Image
              src="/craft/hands-weaving.jpg"
              alt="A weaver's hands knotting cream yarn through the warp with a metal hook"
              fill
              sizes="(max-width: 1023px) 100vw, 50vw"
              className="object-cover"
            />
          </div>
        </div>
      </section>

      {/* Workshop gallery */}
      <section aria-label="Inside the workshop" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:pt-24">
        <SectionHeading
          title="Inside the workshop"
          description="Dye racks, looms and finishing shears — the hands and rooms behind every Sutarya rug."
        />
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            {
              src: "/craft/yarn-drying.jpg",
              alt: "Freshly dyed wool yarn drying on bamboo racks in the workshop yard",
              caption: "Wool drying on the racks after dyeing",
            },
            {
              src: "/craft/rug-trimming.jpg",
              alt: "A craftsman trimming a finished handwoven rug with heavy shears",
              caption: "Every rug is trimmed and checked by hand",
            },
            {
              src: "/craft/showroom-tile.jpg",
              alt: "Rolled handwoven rugs stacked on wooden shelves in the workshop store",
              caption: "Finished pieces, rolled and ready to ship",
            },
          ].map((tile) => (
            <figure key={tile.src} className="space-y-2">
              <div className="relative aspect-[4/3] overflow-hidden rounded-card border border-border/60">
                <Image
                  src={tile.src}
                  alt={tile.alt}
                  fill
                  sizes="(max-width: 639px) 100vw, 33vw"
                  className="object-cover"
                />
              </div>
              <figcaption className="text-xs leading-relaxed text-muted-foreground">{tile.caption}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* New arrivals */}
      <section aria-label="New arrivals" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:pt-24">
        <SectionHeading title="New arrivals" description="Fresh off the loom, added recently." />
        <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {newArrivals.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      </section>

      {/* Trust strip */}
      <section aria-label="Why shop with us" className="mx-auto mt-16 max-w-7xl px-4 sm:px-6 lg:mt-24">
        <div className="grid gap-4 rounded-card border border-border/60 bg-card p-6 sm:grid-cols-2 sm:p-8 lg:grid-cols-4">
          {[
            { icon: Leaf, title: "Handwoven", text: "Every rug is woven by hand — no power looms." },
            { icon: Truck, title: "Free shipping", text: "Across India on orders above ₹4,999." },
            { icon: RefreshCcw, title: "Easy returns", text: "7-day returns on undamaged rugs." },
            { icon: ShieldCheck, title: "Secure payment", text: "UPI payments verified by bank reference (UTR)." },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-terracotta-soft text-terracotta">
                <item.icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">{item.title}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">{item.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Journal */}
      {posts.length > 0 && (
        <section aria-label="From the journal" className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:pt-24">
          <div className="flex items-end justify-between gap-4">
            <SectionHeading title="From the journal" description="Notes on weaving, care and craft." />
            <Link href="/blog" className="hidden shrink-0 text-sm font-medium underline-offset-4 hover:underline sm:block">
              All posts
            </Link>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {posts.map((post) => (
              <Link
                key={post.slug}
                href={`/blog/${post.slug}`}
                className="group rounded-card border border-border/60 bg-card p-5 outline-none focus-visible:ring-2 focus-visible:ring-ring/60 card-lift"
              >
                <p className="text-xs text-muted-foreground">
                  {post.publishedAt ? new Date(post.publishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : ""}
                </p>
                <h3 className="mt-2 font-display text-base font-semibold leading-snug group-hover:underline underline-offset-4">
                  {post.title}
                </h3>
                {post.excerpt && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{post.excerpt}</p>}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Custom order CTA */}
      <section className="mx-auto mt-16 max-w-7xl px-4 pb-4 sm:px-6 lg:mt-24">
        <div className="flex flex-col items-center gap-5 rounded-card bg-primary px-6 py-12 text-center text-primary-foreground sm:py-16">
          <h2 className="max-w-xl font-display text-title font-medium tracking-tight sm:text-display">
            Dreaming of a size or colour we don&rsquo;t stock?
          </h2>
          <p className="max-w-lg text-sm leading-relaxed text-primary-foreground/80 sm:text-base">
            Send us your room, your size and your colours — our weavers will make it to order.
          </p>
          <Button asChild size="lg" variant="outline" className="border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10">
            <Link href="/custom-order">Start a custom order</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
