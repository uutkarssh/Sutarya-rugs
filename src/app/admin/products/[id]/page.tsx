import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Query } from "node-appwrite";

import { getRow, listRows, T } from "@/lib/appwrite/tables";
import { mapCollection, mapImage, mapProduct, mapVariant } from "@/lib/appwrite/models";
import { ProductForm } from "@/components/admin/product-form";
import { Button } from "@/components/ui/button";
import { paiseToInputValue } from "@/lib/money";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Edit product" };

type Params = Promise<{ id: string }>;

export default async function EditProductPage({ params }: { params: Params }) {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const { id } = await params;
  const productRow = await getRow(T.products, id);
  if (!productRow) notFound();
  const product = mapProduct(productRow);

  const [variantRows, imageRows, collectionRows] = await Promise.all([
    listRows(T.productVariants, [Query.equal("productId", id), Query.orderAsc("$createdAt")]),
    listRows(T.productImages, [Query.equal("productId", id), Query.orderAsc("sortOrder")]),
    listRows(T.collections, [Query.orderAsc("sortOrder")]),
  ]);
  const variants = variantRows.map(mapVariant);
  const images = imageRows.map(mapImage);
  const collections = collectionRows.map(mapCollection).map((c) => ({ id: c.id, name: c.name }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">{product.name}</h1>
          <p className="text-sm text-muted-foreground">
            /products/{product.slug}
            {product.archivedAt && " · archived"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href={`/products/${product.slug}`} target="_blank" rel="noopener noreferrer">
              View on store
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/admin/products">Back to products</Link>
          </Button>
        </div>
      </div>

      <ProductForm
        collections={collections}
        initial={{
          id: product.id,
          name: product.name,
          slug: product.slug,
          collectionId: product.collectionId,
          shortDescription: product.shortDescription ?? "",
          description: product.description ?? "",
          material: product.material ?? "",
          weaveType: product.weaveType,
          origin: product.origin ?? "",
          colors: product.colors.join(", "),
          tags: product.tags.join(", "),
          careInstructions: product.careInstructions ?? "",
          weightGrams: String(product.weightGrams),
          isActive: product.isActive,
          isFeatured: product.isFeatured,
          isNew: product.isNew,
          seoTitle: product.seoTitle ?? "",
          seoDescription: product.seoDescription ?? "",
          seoNoindex: product.seoNoindex,
          ogImage: product.ogImage ?? "",
          variants: variants.map((v) => ({
            sku: v.sku,
            label: v.label,
            widthCm: String(v.widthCm),
            lengthCm: String(v.lengthCm),
            price: paiseToInputValue(v.pricePaise),
            compareAt: v.compareAtPaise !== null ? paiseToInputValue(v.compareAtPaise) : "",
            stock: String(v.stock),
          })),
          images: images.map((img) => ({ url: img.url, alt: img.alt, isPrimary: img.isPrimary })),
        }}
      />
    </div>
  );
}
