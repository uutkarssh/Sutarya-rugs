"use server";

import { revalidatePath, updateTag } from "next/cache";
import { ID, Query } from "node-appwrite";

import { requireAdmin } from "@/lib/auth/require-admin";
import { findRow, getRow, listRows, runTransaction, T, updateRow, ROW_ID_PATTERN } from "@/lib/appwrite/tables";
import { mapCollection, mapImage, mapProduct, mapVariant } from "@/lib/appwrite/models";
import { writeAudit } from "@/lib/audit";
import { recordSlugRedirect } from "@/lib/slug-redirects";
import { CATALOG_CACHE_TAG } from "@/lib/catalog-data";
import { slugify, uniqueSlug } from "@/lib/slug";
import { productInput } from "@/lib/validation/product";

export type ActionResult =
  | { ok: true; id?: string; slug?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

function revalidateCatalogue(slug?: string, collectionSlug?: string) {
  updateTag(CATALOG_CACHE_TAG); // unstable_cache catalog readers
  revalidatePath("/");
  revalidatePath("/collections");
  revalidatePath("/search");
  revalidatePath("/sitemap.xml");
  if (slug) revalidatePath(`/products/${slug}`);
  if (collectionSlug) revalidatePath(`/collections/${collectionSlug}`);
}

function zodFieldErrors(error: import("zod").ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

function newId(): string {
  return ID.unique();
}

export async function createProduct(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();

  const parsed = productInput.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: zodFieldErrors(parsed.error) };
  }
  const data = parsed.data;

  // Unique slug (server-generated from name when blank).
  const existingSlugs = new Set((await listRows(T.products)).map((p) => p.slug as string));
  const slug = uniqueSlug(data.slug || data.name, existingSlugs);

  // Unique SKUs across the catalogue (global uniqueness).
  const skuSet = new Set(data.variants.map((v) => v.sku));
  const clash = await listRows(T.productVariants, [Query.equal("sku", [...skuSet])]);
  if (clash.length > 0) {
    return { ok: false, error: `SKU already in use: ${clash.map((c) => c.sku).join(", ")}`, fieldErrors: { "variants.0.sku": "One or more SKUs already exist" } };
  }

  const collectionRow = await getRow(T.collections, data.collectionId);
  if (!collectionRow) return { ok: false, error: "Collection not found." };
  const collection = mapCollection(collectionRow);

  const productId = newId();
  await runTransaction(async (tx) => {
    await tx.create(T.products, productId, {
      name: data.name,
      slug,
      collectionId: data.collectionId,
      shortDescription: data.shortDescription || null,
      description: data.description || null,
      material: data.material || null,
      weaveType: data.weaveType,
      origin: data.origin || null,
      colors: data.colors,
      tags: data.tags,
      careInstructions: data.careInstructions || null,
      weightGrams: data.weightGrams,
      isActive: data.isActive,
      isFeatured: data.isFeatured,
      isNew: data.isNew,
      seoTitle: data.seoTitle || null,
      seoDescription: data.seoDescription || null,
      seoNoindex: data.seoNoindex ?? false,
      ogImage: data.ogImage || null,
      archivedAt: null,
    });
    await tx.createMany(
      T.productVariants,
      data.variants.map((v) => ({
        productId,
        sku: v.sku,
        label: v.label,
        widthCm: v.widthCm,
        lengthCm: v.lengthCm,
        pricePaise: v.pricePaise,
        compareAtPaise: v.compareAtPaise,
        stock: v.stock,
        isActive: true,
      })),
    );
    if (data.images.length > 0) {
      await tx.createMany(
        T.productImages,
        data.images.map((img, i) => ({
          productId,
          url: img.url,
          alt: img.alt,
          sortOrder: i,
          isPrimary: img.isPrimary || (data.images.findIndex((x) => x.isPrimary) === -1 && i === 0),
        })),
      );
    }
  });

  await writeAudit({
    actorProfileId: admin.id,
    action: "product.create",
    entityType: "Product",
    entityId: productId,
    diff: { name: data.name, slug, variants: data.variants.length },
  });
  revalidateCatalogue(slug, collection.slug);

  return { ok: true, id: productId, slug };
}

export async function updateProduct(id: string, payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();

  const existingRow = await getRow(T.products, id);
  if (!existingRow) return { ok: false, error: "Product not found." };
  const existing = mapProduct(existingRow);
  const [variantRows, imageRows, collectionRow] = await Promise.all([
    listRows(T.productVariants, [Query.equal("productId", id)]),
    listRows(T.productImages, [Query.equal("productId", id)]),
    getRow(T.collections, existing.collectionId),
  ]);
  const existingVariants = variantRows.map(mapVariant);
  const existingImages = imageRows.map(mapImage);
  const collectionSlug = collectionRow ? mapCollection(collectionRow).slug : "";

  const parsed = productInput.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: zodFieldErrors(parsed.error) };
  }
  const data = parsed.data;

  // Slug uniqueness (excluding this product).
  const desiredSlug = slugify(data.slug || data.name);
  if (desiredSlug !== existing.slug) {
    const taken = await findRow(T.products, [Query.equal("slug", desiredSlug)]);
    if (taken && taken.$id !== id) {
      return { ok: false, error: "That URL slug is already used by another product.", fieldErrors: { slug: "Slug already in use" } };
    }
  }

  // SKU uniqueness: new SKUs may not collide with OTHER products' variants.
  const skuSet = new Set(data.variants.map((v) => v.sku));
  const clashRows = await listRows(T.productVariants, [Query.equal("sku", [...skuSet])]);
  const clash = clashRows.map(mapVariant).filter((v) => v.productId !== id);
  if (clash.length > 0) {
    return { ok: false, error: `SKU already in use: ${clash.map((c) => c.sku).join(", ")}` };
  }

  const keepSkus = new Set(data.variants.map((v) => v.sku));
  await runTransaction(async (tx) => {
    await tx.update(T.products, id, {
      name: data.name,
      slug: desiredSlug,
      collectionId: data.collectionId,
      shortDescription: data.shortDescription || null,
      description: data.description || null,
      material: data.material || null,
      weaveType: data.weaveType,
      origin: data.origin || null,
      colors: data.colors,
      tags: data.tags,
      careInstructions: data.careInstructions || null,
      weightGrams: data.weightGrams,
      isActive: data.isActive,
      isFeatured: data.isFeatured,
      isNew: data.isNew,
      seoTitle: data.seoTitle || null,
      seoDescription: data.seoDescription || null,
      seoNoindex: data.seoNoindex ?? false,
      ogImage: data.ogImage || null,
      archivedAt: null,
    });

    // Replace variants: delete removed, upsert kept (by sku).
    for (const v of existingVariants) {
      if (!keepSkus.has(v.sku)) await tx.delete(T.productVariants, v.id);
    }
    for (const v of data.variants) {
      const current = existingVariants.find((x) => x.sku === v.sku);
      if (current) {
        await tx.update(T.productVariants, current.id, {
          label: v.label,
          widthCm: v.widthCm,
          lengthCm: v.lengthCm,
          pricePaise: v.pricePaise,
          compareAtPaise: v.compareAtPaise,
          stock: v.stock,
          isActive: true,
        });
      } else {
        await tx.create(T.productVariants, newId(), {
          productId: id,
          sku: v.sku,
          label: v.label,
          widthCm: v.widthCm,
          lengthCm: v.lengthCm,
          pricePaise: v.pricePaise,
          compareAtPaise: v.compareAtPaise,
          stock: v.stock,
          isActive: true,
        });
      }
    }

    // Replace images wholesale (they carry no history).
    for (const img of existingImages) {
      await tx.delete(T.productImages, img.id);
    }
    if (data.images.length > 0) {
      await tx.createMany(
        T.productImages,
        data.images.map((img, i) => ({
          productId: id,
          url: img.url,
          alt: img.alt,
          sortOrder: i,
          isPrimary: img.isPrimary || (data.images.findIndex((x) => x.isPrimary) === -1 && i === 0),
        })),
      );
    }
  });

  await writeAudit({
    actorProfileId: admin.id,
    action: "product.update",
    entityType: "Product",
    entityId: id,
    diff: {
      name: { from: existing.name, to: data.name },
      active: { from: existing.isActive, to: data.isActive },
      minPrice: {
        from: existingVariants.length ? Math.min(...existingVariants.map((v) => v.pricePaise)) : null,
        to: Math.min(...data.variants.map((v) => v.pricePaise)),
      },
    },
  });
  revalidateCatalogue(desiredSlug, collectionSlug);
  if (existing.slug !== desiredSlug) {
    revalidatePath(`/products/${existing.slug}`);
    await recordSlugRedirect(existing.slug, "PRODUCT", desiredSlug);
  }

  return { ok: true, id, slug: desiredSlug };
}

export async function archiveProduct(id: string, archived: boolean): Promise<ActionResult> {
  const admin = await requireAdmin();
  const productRow = await getRow(T.products, id);
  if (!productRow) return { ok: false, error: "Product not found." };
  const product = mapProduct(productRow);
  const collectionRow = await getRow(T.collections, product.collectionId);

  await updateRow(T.products, id, {
    archivedAt: archived ? new Date().toISOString() : null,
    isActive: archived ? false : product.isActive,
  });

  await writeAudit({
    actorProfileId: admin.id,
    action: archived ? "product.archive" : "product.unarchive",
    entityType: "Product",
    entityId: id,
    diff: { name: product.name },
  });
  revalidateCatalogue(product.slug, collectionRow ? mapCollection(collectionRow).slug : undefined);
  return { ok: true };
}

/** Hard delete allowed ONLY when the product has never been ordered. */
export async function deleteProduct(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const productRow = await getRow(T.products, id);
  if (!productRow) return { ok: false, error: "Product not found." };
  const product = mapProduct(productRow);

  const variantRows = await listRows(T.productVariants, [Query.equal("productId", id)]);
  const variants = variantRows.map(mapVariant);
  const itemRows = await listRows(T.orderItems, [Query.equal("variantId", variants.map((v) => v.id))]);
  const orderedCount = itemRows.length;
  if (orderedCount > 0) {
    return { ok: false, error: `This product appears in ${orderedCount} order item(s). Archive it instead — history is never deleted.` };
  }

  await runTransaction(async (tx) => {
    for (const v of variants) await tx.delete(T.productVariants, v.id);
    const imageRows = await listRows(T.productImages, [Query.equal("productId", id)]);
    for (const img of imageRows) await tx.delete(T.productImages, img.$id);
    await tx.delete(T.products, id);
  });
  await writeAudit({
    actorProfileId: admin.id,
    action: "product.delete",
    entityType: "Product",
    entityId: id,
    diff: { name: product.name },
  });
  const collectionRow = await getRow(T.collections, product.collectionId);
  revalidateCatalogue(product.slug, collectionRow ? mapCollection(collectionRow).slug : undefined);
  return { ok: true };
}

export async function duplicateProduct(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const sourceRow = await getRow(T.products, id);
  if (!sourceRow) return { ok: false, error: "Product not found." };
  const source = mapProduct(sourceRow);
  const [variantRows, imageRows] = await Promise.all([
    listRows(T.productVariants, [Query.equal("productId", id)]),
    listRows(T.productImages, [Query.equal("productId", id)]),
  ]);
  const sourceVariants = variantRows.map(mapVariant);
  const sourceImages = imageRows.map(mapImage);

  const existingSlugs = new Set((await listRows(T.products)).map((p) => p.slug as string));
  const slug = uniqueSlug(`${source.slug}-copy`, existingSlugs);

  // Generate non-colliding SKUs by suffixing.
  const allSkus = new Set((await listRows(T.productVariants)).map((v) => v.sku as string));
  const variants = sourceVariants.map((v) => {
    let sku = `${v.sku}-C`;
    let n = 2;
    while (allSkus.has(sku)) sku = `${v.sku}-C${n++}`;
    allSkus.add(sku);
    return {
      sku,
      label: v.label,
      widthCm: v.widthCm,
      lengthCm: v.lengthCm,
      pricePaise: v.pricePaise,
      compareAtPaise: v.compareAtPaise,
      stock: v.stock,
      isActive: v.isActive,
    };
  });

  const copyId = newId();
  await runTransaction(async (tx) => {
    await tx.create(T.products, copyId, {
      name: `${source.name} (Copy)`,
      slug,
      collectionId: source.collectionId,
      shortDescription: source.shortDescription,
      description: source.description,
      material: source.material,
      weaveType: source.weaveType,
      origin: source.origin,
      colors: source.colors,
      tags: source.tags,
      careInstructions: source.careInstructions,
      weightGrams: source.weightGrams,
      isActive: false, // duplicates start inactive, never live by accident
      isFeatured: false,
      isNew: false,
      seoTitle: source.seoTitle,
      seoDescription: source.seoDescription,
      seoNoindex: source.seoNoindex,
      ogImage: source.ogImage,
      archivedAt: null,
    });
    await tx.createMany(
      T.productVariants,
      variants.map((v) => ({ ...v, productId: copyId })),
    );
    if (sourceImages.length > 0) {
      await tx.createMany(
        T.productImages,
        sourceImages.map((img) => ({
          productId: copyId,
          url: img.url,
          alt: img.alt,
          sortOrder: img.sortOrder,
          isPrimary: img.isPrimary,
        })),
      );
    }
  });

  await writeAudit({
    actorProfileId: admin.id,
    action: "product.duplicate",
    entityType: "Product",
    entityId: copyId,
    diff: { from: source.slug, to: slug },
  });
  const collectionRow = await getRow(T.collections, source.collectionId);
  revalidateCatalogue(slug, collectionRow ? mapCollection(collectionRow).slug : undefined);
  return { ok: true, id: copyId };
}

/** Bulk activate/deactivate from the products table. */
export async function setProductsActive(ids: string[], active: boolean): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 200 || ids.some((id) => !ROW_ID_PATTERN.test(id))) {
    return { ok: false, error: "Invalid product selection." };
  }

  const products = (await listRows(T.products)).map(mapProduct).filter((p) => ids.includes(p.id));
  await Promise.all(
    products.map((p) =>
      updateRow(T.products, p.id, { isActive: active, ...(active ? { archivedAt: null } : {}) }),
    ),
  );

  await writeAudit({
    actorProfileId: admin.id,
    action: active ? "product.bulk_activate" : "product.bulk_deactivate",
    entityType: "Product",
    entityId: "bulk",
    diff: { count: products.length },
  });

  revalidatePath("/");
  revalidatePath("/collections");
  revalidatePath("/search");
  return { ok: true };
}
