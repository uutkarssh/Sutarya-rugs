import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { db, withDb } from "@/lib/db";
import { SafeMarkdown } from "@/components/storefront/safe-markdown";

export const revalidate = 300;

type Params = Promise<{ slug: string }>;

async function getPost(slug: string) {
  return withDb("blog.post", null, () =>
    db.blogPost.findFirst({ where: { slug, published: true } }),
  );
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();
  return {
    title: post.seoTitle ?? post.title,
    description: post.seoDescription ?? post.excerpt ?? undefined,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: post.coverImage ? { images: [{ url: post.coverImage }] } : undefined,
  };
}

export default async function BlogPostPage({ params }: { params: Params }) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();

  return (
    <article className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:py-16">
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <Link href="/blog" className="hover:underline underline-offset-4">← Journal</Link>
      </nav>
      <h1 className="mt-4 font-display text-title font-medium tracking-tight sm:text-display">{post.title}</h1>
      {post.publishedAt && (
        <p className="mt-2 text-xs text-muted-foreground">
          {new Date(post.publishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
        </p>
      )}
      {post.coverImage && (
        <div className="image-panel relative mt-6 aspect-[16/9] overflow-hidden rounded-card">
          <Image src={post.coverImage} alt="" fill priority sizes="(max-width: 768px) 100vw, 768px" className="object-cover" />
        </div>
      )}
      <div className="mt-8">
        <SafeMarkdown>{post.body}</SafeMarkdown>
      </div>
    </article>
  );
}
