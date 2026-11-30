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
import { Separator } from "@/components/ui/separator";
import { sampleCatalog } from "@/lib/catalog-view";
import { WEAVE_TYPE_LABELS } from "@/lib/constants";
import { SAMPLE_PRODUCTS } from "@/lib/sample-data";
import { siteUrl } from "@/lib/site";

type Params = Promise<{ slug: string }>;

export function generateStaticParams() {
  return SAMPLE_PRODUCTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const product = SAMPLE_PRODUCTS.find((p) => p.slug === slug);
  if (!product) return { title: "Product not found" };
  return {
    title: product.name,
    description: product.shortDescription,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: {
      title: product.name,
      description: product.shortDescription,
      images: [{ url: product.images[0].file, alt: product.images[0].alt }],
    },
  };
}

export default async function ProductPage({ params }: { params: Params }) {
  const { slug } = await params;
  const product = SAMPLE_PRODUCTS.find((p) => p.slug === slug);
  if (!product) notFound();

  const collection = product.collectionSlug;
  const related = sampleCatalog(collection)
    .filter((p) => p.slug !== product.slug)
    .slice(0, 4);

  const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? null;
  const whatsappHref =
    whatsappNumber && /^\d{10,15}$/.test(whatsappNumber)
      ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
          `Hello Sutarya Rugs! I'm interested in "${product.name}" — ${siteUrl}/products/${product.slug}`,
        )}`
      : null;

  const specs: [string, string][] = [
    ["Material", product.material],
    ["Weave", WEAVE_TYPE_LABELS[product.weaveType]],
    ["Origin", product.origin],
    ["Colours", product.colors.join(", ")],
    ["Weight", product.weightGrams >= 1000 ? `${(product.weightGrams / 1000).toFixed(1)} kg` : `${product.weightGrams} g`],
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link href="/" className="hover:underline underline-offset-4">Home</Link></li>
          <li aria-hidden="true">/</li>
          <li><Link href="/collections" className="hover:underline underline-offset-4">Collections</Link></li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href={`/collections/${collection}`} className="hover:underline underline-offset-4">
              {collection.replace(/-/g, " ")}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-foreground">{product.name}</li>
        </ol>
      </nav>

      <div className="mt-6 grid gap-10 lg:grid-cols-2">
        <ProductGallery
          images={product.images.map((i) => ({ url: i.file, alt: i.alt }))}
          productName={product.name}
        />

        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {product.isNew && <Badge variant="terracotta">New</Badge>}
              {(product.weaveType === "HAND_KNOTTED" || product.weaveType === "HANDWOVEN") && (
                <Badge variant="secondary">Handwoven</Badge>
              )}
            </div>
            <h1 className="font-display text-title font-medium tracking-tight sm:text-display">{product.name}</h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{product.shortDescription}</p>
          </div>

          <PurchasePanel
            productSlug={product.slug}
            productName={product.name}
            imageUrl={product.images[0].file}
            variants={product.variants.map((v) => ({
              sku: v.sku,
              label: v.label,
              pricePaise: v.pricePaise,
              compareAtPaise: v.compareAtPaise,
              stock: v.stock,
            }))}
          />

          {whatsappHref && (
            <Button asChild variant="outline" className="w-full">
              <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="size-4" aria-hidden="true" />
                Enquire on WhatsApp
              </a>
            </Button>
          )}

          <div className="grid gap-3 rounded-card border border-border/60 bg-card p-5 text-sm sm:grid-cols-2">
            <p className="flex items-start gap-2 text-muted-foreground">
              <Truck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Free shipping above ₹4,999 · dispatched in 3–5 working days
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
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{product.description}</p>
          <Separator className="my-4" />
          <h3 className="text-sm font-semibold">Care instructions</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">{product.careInstructions}</p>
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

      {/* Related products */}
      {related.length > 0 && (
        <section aria-label="Related products" className="mt-16">
          <SectionHeading title="You may also like" description={`More from our ${collection.replace(/-/g, " ")} collection.`} />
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
