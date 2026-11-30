"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/require-admin";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { slugify, uniqueSlug } from "@/lib/slug";
import { collectionInput } from "@/lib/validation/product";
import type { ActionResult } from "@/actions/admin/products";

function revalidateCollections(slug?: string) {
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

  const existingSlugs = new Set((await db.collection.findMany({ select: { slug: true } })).map((c) => c.slug));
  const slug = uniqueSlug(data.slug || data.name, existingSlugs);

  const collection = await db.collection.create({
    data: {
      name: data.name,
      slug,
      group: data.group,
      description: data.description || null,
      imageUrl: data.imageUrl || null,
      sortOrder: data.sortOrder,
      isActive: data.isActive,
    },
  });

  await writeAudit({
    actorProfileId: admin.id,
    action: "collection.create",
    entityType: "Collection",
    entityId: collection.id,
    diff: { name: collection.name, slug },
  });
  revalidateCollections(slug);
  return { ok: true, id: collection.id };
}

export async function updateCollection(id: string, payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();

  const existing = await db.collection.findUnique({ where: { id } });
  if (!existing) return { ok: false, error: "Collection not found." };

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
    const taken = await db.collection.findFirst({ where: { slug: desiredSlug, NOT: { id } }, select: { id: true } });
    if (taken) return { ok: false, error: "That slug is already used by another collection." };
  }

  await db.collection.update({
    where: { id },
    data: {
      name: data.name,
      slug: desiredSlug,
      group: data.group,
      description: data.description || null,
      imageUrl: data.imageUrl || null,
      sortOrder: data.sortOrder,
      isActive: data.isActive,
    },
  });

  await writeAudit({
    actorProfileId: admin.id,
    action: "collection.update",
    entityType: "Collection",
    entityId: id,
    diff: { name: { from: existing.name, to: data.name }, active: { from: existing.isActive, to: data.isActive } },
  });
  revalidateCollections(desiredSlug);
  if (existing.slug !== desiredSlug) revalidatePath(`/collections/${existing.slug}`);
  return { ok: true, id };
}

export async function deleteCollection(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const collection = await db.collection.findUnique({ where: { id }, include: { _count: { select: { products: true } } } });
  if (!collection) return { ok: false, error: "Collection not found." };
  if (collection._count.products > 0) {
    return { ok: false, error: `This collection still holds ${collection._count.products} product(s). Move or delete them first.` };
  }

  await db.collection.delete({ where: { id } });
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
