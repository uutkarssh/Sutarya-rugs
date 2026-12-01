import type { MetadataRoute } from "next";
import { Query } from "node-appwrite";

import { listRows, T } from "@/lib/appwrite/tables";
import { mapBlogPost, mapCollection, mapProduct, mapSitePage } from "@/lib/appwrite/models";
import { withData } from "@/lib/appwrite/client";
import { siteUrl } from "@/lib/site";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, collections, pages, posts] = await Promise.all([
    withData("sitemap.products", [] as { slug: string; updatedAt: Date }[], async () =>
      (await listRows(T.products, [Query.equal("isActive", true), Query.isNull("archivedAt")])).map(mapProduct)),
    withData("sitemap.collections", [] as { slug: string; updatedAt: Date }[], async () =>
      (await listRows(T.collections, [Query.equal("isActive", true)])).map(mapCollection)),
    withData("sitemap.pages", [] as { slug: string; updatedAt: Date }[], async () =>
      (await listRows(T.sitePages, [Query.equal("published", true)])).map(mapSitePage)),
    withData("sitemap.posts", [] as { slug: string; updatedAt: Date }[], async () =>
      (await listRows(T.blogPosts, [Query.equal("published", true)])).map(mapBlogPost)),
  ]);

  // noindex-ed entities stay OUT of the sitemap (Fix request 2 §6.3).
  const indexableProducts = products.filter((p) => !(p as { seoNoindex?: boolean }).seoNoindex);
  const indexablePages = pages.filter((p) => !(p as { seoNoindex?: boolean }).seoNoindex);
  const indexablePosts = posts.filter((p) => !(p as { seoNoindex?: boolean }).seoNoindex);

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
    ...indexableProducts.map((p) => ({
      url: `${siteUrl}/products/${p.slug}`,
      lastModified: p.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...indexablePages.map((p) => ({
      url: `${siteUrl}/pages/${p.slug}`,
      lastModified: p.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.3,
    })),
    ...indexablePosts.map((p) => ({
      url: `${siteUrl}/blog/${p.slug}`,
      lastModified: p.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
  ];
}
