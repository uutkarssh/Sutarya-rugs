import type { MetadataRoute } from "next";

import { db, withDb } from "@/lib/db";
import { siteUrl } from "@/lib/site";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, collections, pages, posts] = await Promise.all([
    withDb("sitemap.products", [] as { slug: string; updatedAt: Date }[], () =>
      db.product.findMany({ where: { isActive: true, archivedAt: null }, select: { slug: true, updatedAt: true } })),
    withDb("sitemap.collections", [] as { slug: string; updatedAt: Date }[], () =>
      db.collection.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } })),
    withDb("sitemap.pages", [] as { slug: string; updatedAt: Date }[], () =>
      db.sitePage.findMany({ where: { published: true }, select: { slug: true, updatedAt: true } })),
    withDb("sitemap.posts", [] as { slug: string; updatedAt: Date }[], () =>
      db.blogPost.findMany({ where: { published: true }, select: { slug: true, updatedAt: true } })),
  ]);

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: siteUrl, changeFrequency: "daily", priority: 1 },
    { url: `${siteUrl}/collections`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${siteUrl}/blog`, changeFrequency: "weekly", priority: 0.5 },
    { url: `${siteUrl}/custom-order`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${siteUrl}/wholesale`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${siteUrl}/track-order`, changeFrequency: "monthly", priority: 0.3 },
  ];

  return [
    ...staticRoutes,
    ...collections.map((c) => ({
      url: `${siteUrl}/collections/${c.slug}`,
      lastModified: c.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...products.map((p) => ({
      url: `${siteUrl}/products/${p.slug}`,
      lastModified: p.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...pages.map((p) => ({
      url: `${siteUrl}/pages/${p.slug}`,
      lastModified: p.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.3,
    })),
    ...posts.map((p) => ({
      url: `${siteUrl}/blog/${p.slug}`,
      lastModified: p.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
  ];
}
