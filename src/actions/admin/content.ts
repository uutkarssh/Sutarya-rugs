"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ID, Query } from "node-appwrite";

import { requireAdmin } from "@/lib/auth/require-admin";
import { createRow, deleteRow, findRow, getRow, T, updateRow } from "@/lib/appwrite/tables";
import { mapBlogPost, mapSitePage } from "@/lib/appwrite/models";
import { writeAudit } from "@/lib/audit";
import { recordSlugRedirect } from "@/lib/slug-redirects";
import { slugify } from "@/lib/slug";
import type { ActionResult } from "@/actions/admin/products";

/** Blog posts and content pages (spec Section J): markdown CRUD. */

const postInput = z
  .object({
    title: z.string().trim().min(2, "Title is required").max(160),
    slug: z.string().trim().max(90).optional().or(z.literal("")),
    excerpt: z.string().trim().max(400).optional().or(z.literal("")),
    body: z.string().trim().min(1, "Body (markdown) is required").max(100000),
    coverImage: z.string().trim().max(2048).optional().or(z.literal("")),
    published: z.boolean().default(false),
    seoTitle: z.string().trim().max(200).optional().or(z.literal("")),
    seoDescription: z.string().trim().max(320).optional().or(z.literal("")),
    seoNoindex: z.boolean().optional(),
    ogImage: z.string().trim().max(2048).optional().or(z.literal("")),
  })
  .strict();

const pageInput = z
  .object({
    title: z.string().trim().min(2, "Title is required").max(160),
    slug: z.string().trim().max(90).optional().or(z.literal("")),
    body: z.string().trim().min(1, "Body (markdown) is required").max(100000),
    published: z.boolean().default(true),
    seoTitle: z.string().trim().max(200).optional().or(z.literal("")),
    seoDescription: z.string().trim().max(320).optional().or(z.literal("")),
    seoNoindex: z.boolean().optional(),
    ogImage: z.string().trim().max(2048).optional().or(z.literal("")),
  })
  .strict();

function revalidateContent(slug: string, kind: "blog" | "pages") {
  revalidatePath(kind === "blog" ? "/blog" : "/pages/[slug]");
  if (kind === "blog") {
    revalidatePath(`/blog/${slug}`);
  } else {
    revalidatePath(`/pages/${slug}`);
  }
  revalidatePath("/");
  revalidatePath("/sitemap.xml");
}

// ---------- Blog ----------

export async function saveBlogPost(id: string | null, payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = postInput.safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please fix the form." };
  const d = parsed.data;

  const desiredSlug = slugify(d.slug || d.title);
  const clash = await findRow(T.blogPosts, [Query.equal("slug", desiredSlug)]);
  if (clash && clash.$id !== id) return { ok: false, error: "That slug is already used by another post." };

  const existingRow = id ? await getRow(T.blogPosts, id) : null;
  const existing = existingRow ? mapBlogPost(existingRow) : null;
  if (id && !existing) return { ok: false, error: "Post not found." };

  const data = {
    title: d.title,
    slug: desiredSlug,
    excerpt: d.excerpt || null,
    body: d.body,
    coverImage: d.coverImage || null,
    published: d.published,
    publishedAt: d.published ? (existing?.publishedAt ?? new Date()).toISOString() : null,
    seoTitle: d.seoTitle || null,
    seoDescription: d.seoDescription || null,
    seoNoindex: d.seoNoindex ?? false,
    ogImage: d.ogImage || null,
  };

  const postId = existing ? existing.id : ID.unique();
  if (existing) {
    await updateRow(T.blogPosts, postId, data);
  } else {
    await createRow(T.blogPosts, postId, data);
  }

  await writeAudit({
    actorProfileId: admin.id,
    action: id ? "blog.update" : "blog.create",
    entityType: "BlogPost",
    entityId: postId,
    diff: { title: d.title, published: d.published },
  });
  if (existing && existing.slug !== desiredSlug) {
    await recordSlugRedirect(existing.slug, "POST", desiredSlug);
  }
  revalidateContent(desiredSlug, "blog");
  revalidatePath("/admin/blog");
  return { ok: true, id: postId };
}

export async function deleteBlogPost(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const postRow = await getRow(T.blogPosts, id);
  if (!postRow) return { ok: false, error: "Post not found." };
  const post = mapBlogPost(postRow);

  await deleteRow(T.blogPosts, id);
  await writeAudit({
    actorProfileId: admin.id,
    action: "blog.delete",
    entityType: "BlogPost",
    entityId: id,
    diff: { title: post.title },
  });
  revalidateContent(post.slug, "blog");
  revalidatePath("/admin/blog");
  return { ok: true };
}

// ---------- Pages ----------

export async function saveSitePage(id: string | null, payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = pageInput.safeParse(payload);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please fix the form." };
  const d = parsed.data;

  const desiredSlug = slugify(d.slug || d.title);
  const clash = await findRow(T.sitePages, [Query.equal("slug", desiredSlug)]);
  if (clash && clash.$id !== id) return { ok: false, error: "That slug is already used by another page." };

  const existingRow = id ? await getRow(T.sitePages, id) : null;
  const existing = existingRow ? mapSitePage(existingRow) : null;
  if (id && !existing) return { ok: false, error: "Page not found." };

  const data = {
    title: d.title,
    slug: desiredSlug,
    body: d.body,
    published: d.published,
    seoTitle: d.seoTitle || null,
    seoDescription: d.seoDescription || null,
    seoNoindex: d.seoNoindex ?? false,
    ogImage: d.ogImage || null,
  };

  const pageId = existing ? existing.id : ID.unique();
  if (existing) {
    await updateRow(T.sitePages, pageId, data);
  } else {
    await createRow(T.sitePages, pageId, data);
  }

  await writeAudit({
    actorProfileId: admin.id,
    action: id ? "page.update" : "page.create",
    entityType: "SitePage",
    entityId: pageId,
    diff: { title: d.title, published: d.published },
  });
  if (existing && existing.slug !== desiredSlug) {
    await recordSlugRedirect(existing.slug, "PAGE", desiredSlug);
  }
  revalidateContent(desiredSlug, "pages");
  revalidatePath("/admin/pages");
  return { ok: true, id: pageId };
}

export async function deleteSitePage(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const pageRow = await getRow(T.sitePages, id);
  if (!pageRow) return { ok: false, error: "Page not found." };
  const page = mapSitePage(pageRow);

  await deleteRow(T.sitePages, id);
  await writeAudit({
    actorProfileId: admin.id,
    action: "page.delete",
    entityType: "SitePage",
    entityId: id,
    diff: { title: page.title },
  });
  revalidateContent(page.slug, "pages");
  revalidatePath("/admin/pages");
  return { ok: true };
}
