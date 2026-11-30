"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/require-admin";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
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
  const clash = await db.blogPost.findFirst({
    where: { slug: desiredSlug, ...(id ? { NOT: { id } } : {}) },
    select: { id: true },
  });
  if (clash) return { ok: false, error: "That slug is already used by another post." };

  const data = {
    title: d.title,
    slug: desiredSlug,
    excerpt: d.excerpt || null,
    body: d.body,
    coverImage: d.coverImage || null,
    published: d.published,
    publishedAt: d.published ? new Date() : null,
    seoTitle: d.seoTitle || null,
    seoDescription: d.seoDescription || null,
  };

  const post = id
    ? await (async () => {
        const existing = await db.blogPost.findUnique({ where: { id } });
        if (!existing) throw new Error("NOT_FOUND");
        return db.blogPost.update({
          where: { id },
          data: { ...data, publishedAt: d.published ? (existing.publishedAt ?? new Date()) : null },
        });
      })()
    : await db.blogPost.create({ data });

  await writeAudit({
    actorProfileId: admin.id,
    action: id ? "blog.update" : "blog.create",
    entityType: "BlogPost",
    entityId: post.id,
    diff: { title: post.title, published: post.published },
  });
  revalidateContent(post.slug, "blog");
  revalidatePath("/admin/blog");
  return { ok: true, id: post.id };
}

export async function deleteBlogPost(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const post = await db.blogPost.findUnique({ where: { id } });
  if (!post) return { ok: false, error: "Post not found." };

  await db.blogPost.delete({ where: { id } });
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
  const clash = await db.sitePage.findFirst({
    where: { slug: desiredSlug, ...(id ? { NOT: { id } } : {}) },
    select: { id: true },
  });
  if (clash) return { ok: false, error: "That slug is already used by another page." };

  const data = {
    title: d.title,
    slug: desiredSlug,
    body: d.body,
    published: d.published,
    seoTitle: d.seoTitle || null,
    seoDescription: d.seoDescription || null,
  };

  const page = id
    ? await (async () => {
        const existing = await db.sitePage.findUnique({ where: { id } });
        if (!existing) throw new Error("NOT_FOUND");
        return db.sitePage.update({ where: { id }, data });
      })()
    : await db.sitePage.create({ data });

  await writeAudit({
    actorProfileId: admin.id,
    action: id ? "page.update" : "page.create",
    entityType: "SitePage",
    entityId: page.id,
    diff: { title: page.title, published: page.published },
  });
  revalidateContent(page.slug, "pages");
  revalidatePath("/admin/pages");
  return { ok: true, id: page.id };
}

export async function deleteSitePage(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const page = await db.sitePage.findUnique({ where: { id } });
  if (!page) return { ok: false, error: "Page not found." };

  await db.sitePage.delete({ where: { id } });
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
