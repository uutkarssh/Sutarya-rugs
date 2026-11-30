"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/require-admin";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { slugify, uniqueSlug } from "@/lib/slug";
import { productInput } from "@/lib/validation/product";

export type ActionResult =
  | { ok: true; id?: string; slug?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

function revalidateCatalogue(slug?: string, collectionSlug?: string) {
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

export async function createProduct(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();

  const parsed = productInput.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: zodFieldErrors(parsed.error) };
  }
  const data = parsed.data;

  // Unique slug (server-generated from name when blank).
  const existingSlugs = new Set((await db.product.findMany({ select: { slug: true } })).map((p) => p.slug));
  const slug = uniqueSlug(data.slug || data.name, existingSlugs);

  // Unique SKUs across the catalogue (global uniqueness).
  const skuSet = new Set(data.variants.map((v) => v.sku));
  const clash = await db.productVariant.findMany({ where: { sku: { in: [...skuSet] } }, select: { sku: true } });
  if (clash.length > 0) {
    return { ok: false, error: `SKU already in use: ${clash.map((c) => c.sku).join(", ")}`, fieldErrors: { "variants.0.sku": "One or more SKUs already exist" } };
  }

  const product = await db.product.create({
    data: {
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
      variants: {
        create: data.variants.map((v) => ({
          sku: v.sku,
          label: v.label,
          widthCm: v.widthCm,
          lengthCm: v.lengthCm,
          pricePaise: v.pricePaise,
          compareAtPaise: v.compareAtPaise,
          stock: v.stock,
          isActive: true,
        })),
      },
      images: {
        create: data.images.map((img, i) => ({
          url: img.url,
          alt: img.alt,
          sortOrder: i,
          isPrimary: img.isPrimary || (data.images.findIndex((x) => x.isPrimary) === -1 && i === 0),
        })),
      },
    },
    include: { collection: { select: { slug: true } } },
  });

  await writeAudit({
    actorProfileId: admin.id,
    action: "product.create",
    entityType: "Product",
    entityId: product.id,
    diff: { name: product.name, slug: product.slug, variants: data.variants.length },
  });
  revalidateCatalogue(product.slug, product.collection.slug);

  return { ok: true, id: product.id, slug: product.slug };
}

export async function updateProduct(id: string, payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();

  const existing = await db.product.findUnique({
    where: { id },
    include: { variants: true, images: true, collection: { select: { slug: true } } },
  });
  if (!existing) return { ok: false, error: "Product not found." };

  const parsed = productInput.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: zodFieldErrors(parsed.error) };
  }
  const data = parsed.data;

  // Slug uniqueness (excluding this product).
  const desiredSlug = slugify(data.slug || data.name);
  if (desiredSlug !== existing.slug) {
    const taken = await db.product.findFirst({ where: { slug: desiredSlug, NOT: { id } }, select: { id: true } });
    if (taken) {
      return { ok: false, error: "That URL slug is already used by another product.", fieldErrors: { slug: "Slug already in use" } };
    }
  }

  // SKU uniqueness: new SKUs may not collide with OTHER products' variants.
  const skuSet = new Set(data.variants.map((v) => v.sku));
  const clash = await db.productVariant.findMany({
    where: { sku: { in: [...skuSet] }, productId: { not: id } },
    select: { sku: true },
  });
  if (clash.length > 0) {
    return { ok: false, error: `SKU already in use: ${clash.map((c) => c.sku).join(", ")}` };
  }

  await db.$transaction(async (tx) => {
    await tx.product.update({
      where: { id },
      data: {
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
        archivedAt: null,
      },
    });

    // Replace variants: delete removed, upsert kept (by sku).
    const keepSkus = new Set(data.variants.map((v) => v.sku));
    await tx.productVariant.deleteMany({ where: { productId: id, sku: { notIn: [...keepSkus] } } });
    for (const v of data.variants) {
      const current = existing.variants.find((x) => x.sku === v.sku);
      if (current) {
        await tx.productVariant.update({
          where: { id: current.id },
          data: {
            label: v.label,
            widthCm: v.widthCm,
            lengthCm: v.lengthCm,
            pricePaise: v.pricePaise,
            compareAtPaise: v.compareAtPaise,
            stock: v.stock,
            isActive: true,
          },
        });
      } else {
        await tx.productVariant.create({
          data: {
            productId: id,
            sku: v.sku,
            label: v.label,
            widthCm: v.widthCm,
            lengthCm: v.lengthCm,
            pricePaise: v.pricePaise,
            compareAtPaise: v.compareAtPaise,
            stock: v.stock,
            isActive: true,
          },
        });
      }
    }

    // Replace images wholesale (they carry no history).
    await tx.productImage.deleteMany({ where: { productId: id } });
    if (data.images.length > 0) {
      await tx.productImage.createMany({
        data: data.images.map((img, i) => ({
          productId: id,
          url: img.url,
          alt: img.alt,
          sortOrder: i,
          isPrimary: img.isPrimary || (data.images.findIndex((x) => x.isPrimary) === -1 && i === 0),
        })),
      });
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
        from: existing.variants.length ? Math.min(...existing.variants.map((v) => v.pricePaise)) : null,
        to: Math.min(...data.variants.map((v) => v.pricePaise)),
      },
    },
  });
  revalidateCatalogue(desiredSlug, existing.collection.slug);
  if (existing.slug !== desiredSlug) revalidatePath(`/products/${existing.slug}`);

  return { ok: true, id, slug: desiredSlug };
}

export async function archiveProduct(id: string, archived: boolean): Promise<ActionResult> {
  const admin = await requireAdmin();
  const product = await db.product.findUnique({ where: { id }, include: { collection: { select: { slug: true } } } });
  if (!product) return { ok: false, error: "Product not found." };

  await db.product.update({
    where: { id },
    data: { archivedAt: archived ? new Date() : null, isActive: archived ? false : product.isActive },
  });

  await writeAudit({
    actorProfileId: admin.id,
    action: archived ? "product.archive" : "product.unarchive",
    entityType: "Product",
    entityId: id,
    diff: { name: product.name },
  });
  revalidateCatalogue(product.slug, product.collection.slug);
  return { ok: true };
}

/** Hard delete allowed ONLY when the product has never been ordered. */
export async function deleteProduct(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const product = await db.product.findUnique({
    where: { id },
    include: { variants: { select: { id: true } }, collection: { select: { slug: true } } },
  });
  if (!product) return { ok: false, error: "Product not found." };

  const orderedCount = await db.orderItem.count({ where: { variantId: { in: product.variants.map((v) => v.id) } } });
  if (orderedCount > 0) {
    return { ok: false, error: `This product appears in ${orderedCount} order item(s). Archive it instead — history is never deleted.` };
  }

  await db.product.delete({ where: { id } });
  await writeAudit({
    actorProfileId: admin.id,
    action: "product.delete",
    entityType: "Product",
    entityId: id,
    diff: { name: product.name },
  });
  revalidateCatalogue(product.slug, product.collection.slug);
  return { ok: true };
}

export async function duplicateProduct(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const source = await db.product.findUnique({
    where: { id },
    include: { variants: true, images: true, collection: { select: { slug: true } } },
  });
  if (!source) return { ok: false, error: "Product not found." };

  const existingSlugs = new Set((await db.product.findMany({ select: { slug: true } })).map((p) => p.slug));
  const slug = uniqueSlug(`${source.slug}-copy`, existingSlugs);

  // Generate non-colliding SKUs by suffixing.
  const allSkus = new Set((await db.productVariant.findMany({ select: { sku: true } })).map((v) => v.sku));
  const variants = source.variants.map((v) => {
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

  const copy = await db.product.create({
    data: {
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
      variants: { create: variants },
      images: {
        create: source.images.map((img) => ({
          url: img.url,
          alt: img.alt,
          sortOrder: img.sortOrder,
          isPrimary: img.isPrimary,
        })),
      },
    },
  });

  await writeAudit({
    actorProfileId: admin.id,
    action: "product.duplicate",
    entityType: "Product",
    entityId: copy.id,
    diff: { from: source.slug, to: slug },
  });
  revalidateCatalogue(copy.slug, source.collection.slug);
  return { ok: true, id: copy.id };
}

/** Bulk activate/deactivate from the products table. */
export async function setProductsActive(ids: string[], active: boolean): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 200) {
    return { ok: false, error: "Invalid product selection." };
  }

  const result = await db.product.updateMany({
    where: { id: { in: ids } },
    data: { isActive: active, archivedAt: active ? null : undefined },
  });

  await writeAudit({
    actorProfileId: admin.id,
    action: active ? "product.bulk_activate" : "product.bulk_deactivate",
    entityType: "Product",
    entityId: "bulk",
    diff: { count: result.count },
  });

  revalidatePath("/");
  revalidatePath("/collections");
  revalidatePath("/search");
  return { ok: true };
}
