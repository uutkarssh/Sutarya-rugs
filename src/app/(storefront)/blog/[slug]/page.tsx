import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Query } from "node-appwrite";

import { findRow, T } from "@/lib/appwrite/tables";
import { mapBlogPost } from "@/lib/appwrite/models";
import { withData } from "@/lib/appwrite/client";
import { SafeMarkdown } from "@/components/storefront/safe-markdown";
import { siteUrl } from "@/lib/site";
import { SITE_NAME } from "@/lib/constants";
import { findRedirectedSlug } from "@/lib/slug-redirects";

export const revalidate = 300;

type Params = Promise<{ slug: string }>;

async function getPost(slug: string) {
  return withData("blog.post", null, async () => {
    const row = await findRow(T.blogPosts, [Query.equal("slug", slug), Query.equal("published", true)]);
    return row ? mapBlogPost(row) : null;
  });
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) {
    const redirected = await findRedirectedSlug(slug, "POST");
    if (redirected) permanentRedirect(`/blog/${redirected}`);
    notFound();
  }
  const image = post.ogImage ?? post.coverImage ?? undefined;
  return {
    title: post.seoTitle ?? post.title,
    description: post.seoDescription ?? post.excerpt ?? undefined,
    alternates: { canonical: `/blog/${post.slug}` },
    robots: post.seoNoindex ? { index: false, follow: true } : undefined,
    openGraph: {
      type: "article",
      title: post.seoTitle ?? post.title,
      description: post.seoDescription ?? post.excerpt ?? undefined,
      images: image ? [{ url: image }] : undefined,
    },
  };
}

export default async function BlogPostPage({ params }: { params: Params }) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) {
    const redirected = await findRedirectedSlug(slug, "POST");
    if (redirected) permanentRedirect(`/blog/${redirected}`);
    notFound();
  }

  // BlogPosting structured data (Fix request 2 §6.2).
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.seoDescription ?? post.excerpt ?? undefined,
    image: post.ogImage ?? post.coverImage ?? undefined,
    datePublished: post.publishedAt ? post.publishedAt.toISOString() : undefined,
    dateModified: post.updatedAt.toISOString(),
    author: { "@type": "Organization", name: SITE_NAME, url: siteUrl },
    publisher: { "@type": "Organization", name: SITE_NAME, url: siteUrl },
    mainEntityOfPage: `${siteUrl}/blog/${post.slug}`,
  };

  return (
    <article className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:py-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <Link href="/blog" className="hover:underline underline-offset-4">← Journal</Link>
      </nav>
      <h1 className="mt-4 font-display text-title font-medium tracking-tight sm:text-display">{post.title}</h1>
      {post.publishedAt && (
        <p className="mt-2 text-xs text-muted-foreground">
          {post.publishedAt.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
        </p>
      )}
      {post.coverImage && (
        <div className="image-panel relative mt-6 aspect-[16/9] overflow-hidden rounded-card">
          <Image src={post.coverImage} alt={post.title} fill priority sizes="(max-width: 768px) 100vw, 768px" className="object-cover" />
        </div>
      )}
      <div className="mt-8">
        <SafeMarkdown>{post.body}</SafeMarkdown>
      </div>
    </article>
  );
}
