"use server";

import { revalidatePath, updateTag } from "next/cache";
import { ID, Query } from "node-appwrite";

import { requireAdmin } from "@/lib/auth/require-admin";
import { createRow, deleteRow, findRow, getRow, listRows, T, updateRow } from "@/lib/appwrite/tables";
import { mapCollection } from "@/lib/appwrite/models";
import { writeAudit } from "@/lib/audit";
import { recordSlugRedirect } from "@/lib/slug-redirects";
import { CATALOG_CACHE_TAG } from "@/lib/catalog-data";
import { slugify, uniqueSlug } from "@/lib/slug";
import { collectionInput } from "@/lib/validation/product";
import type { ActionResult } from "@/actions/admin/products";

function revalidateCollections(slug?: string) {
  updateTag(CATALOG_CACHE_TAG); // unstable_cache catalog readers
  revalidatePath("/");
  revalidatePath("/collections");
  revalidatePath("/sitemap.xml");
  if (slug) revalidatePath(`/collections/${slug}`);
}

export async function createCollection(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();

  const parsed = collectionInput.safeParse(payload);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "form";
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };
  }
  const data = parsed.data;

  const existingSlugs = new Set((await listRows(T.collections)).map((c) => c.slug as string));
  const slug = uniqueSlug(data.slug || data.name, existingSlugs);

  const collectionId = ID.unique();
  await createRow(T.collections, collectionId, {
    name: data.name,
    slug,
    group: data.group,
    description: data.description || null,
    imageUrl: data.imageUrl || null,
    sortOrder: data.sortOrder,
    isActive: data.isActive,
    seoTitle: data.seoTitle || null,
    seoDescription: data.seoDescription || null,
    seoNoindex: data.seoNoindex ?? false,
    ogImage: data.ogImage || null,
  });

  await writeAudit({
    actorProfileId: admin.id,
    action: "collection.create",
    entityType: "Collection",
    entityId: collectionId,
    diff: { name: data.name, slug },
  });
  revalidateCollections(slug);
  return { ok: true, id: collectionId };
}

export async function updateCollection(id: string, payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();

  const existingRow = await getRow(T.collections, id);
  if (!existingRow) return { ok: false, error: "Collection not found." };
  const existing = mapCollection(existingRow);

  const parsed = collectionInput.safeParse(payload);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "form";
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };
  }
  const data = parsed.data;

  const desiredSlug = slugify(data.slug || data.name);
  if (desiredSlug !== existing.slug) {
    const taken = await findRow(T.collections, [Query.equal("slug", desiredSlug)]);
    if (taken && taken.$id !== id) {
      return { ok: false, error: "That slug is already used by another collection." };
    }
  }

  await updateRow(T.collections, id, {
    name: data.name,
    slug: desiredSlug,
    group: data.group,
    description: data.description || null,
    imageUrl: data.imageUrl || null,
    sortOrder: data.sortOrder,
    isActive: data.isActive,
    seoTitle: data.seoTitle || null,
    seoDescription: data.seoDescription || null,
    seoNoindex: data.seoNoindex ?? false,
    ogImage: data.ogImage || null,
  });

  await writeAudit({
    actorProfileId: admin.id,
    action: "collection.update",
    entityType: "Collection",
    entityId: id,
    diff: { name: { from: existing.name, to: data.name }, active: { from: existing.isActive, to: data.isActive } },
  });
  revalidateCollections(desiredSlug);
  if (existing.slug !== desiredSlug) {
    revalidatePath(`/collections/${existing.slug}`);
    await recordSlugRedirect(existing.slug, "COLLECTION", desiredSlug);
  }
  return { ok: true, id };
}

export async function deleteCollection(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const collectionRow = await getRow(T.collections, id);
  if (!collectionRow) return { ok: false, error: "Collection not found." };
  const collection = mapCollection(collectionRow);

  const products = await listRows(T.products, [Query.equal("collectionId", id)], { all: false, pageSize: 1 });
  if (products.length > 0) {
    return { ok: false, error: "This collection still holds product(s). Move or delete them first." };
  }

  await deleteRow(T.collections, id);
  await writeAudit({
    actorProfileId: admin.id,
    action: "collection.delete",
    entityType: "Collection",
    entityId: id,
    diff: { name: collection.name },
  });
  revalidateCollections(collection.slug);
  return { ok: true };
}
