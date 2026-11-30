import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Query } from "node-appwrite";

import { listRows, T } from "@/lib/appwrite/tables";
import { mapBlogPost } from "@/lib/appwrite/models";
import { withData } from "@/lib/appwrite/client";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Journal",
  description: "Notes on weaving, rug care and craft from Sutarya Rugs, Bhadohi.",
  alternates: { canonical: "/blog" },
};

export default async function BlogIndexPage() {
  const posts = await withData("blog.index", [] as ReturnType<typeof mapBlogPost>[], async () =>
    (
      await listRows(T.blogPosts, [Query.equal("published", true), Query.orderDesc("publishedAt")])
    ).map(mapBlogPost),
  );

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:py-16">
      <h1 className="font-display text-title font-medium tracking-tight sm:text-display">Journal</h1>
      <p className="mt-2 text-sm text-muted-foreground sm:text-base">Notes on weaving, care and craft.</p>

      {posts.length === 0 ? (
        <p className="mt-12 rounded-card border border-dashed border-sand-deep bg-card p-12 text-center text-sm text-muted-foreground">
          No posts yet — the first one is on the loom.
        </p>
      ) : (
        <ul className="mt-10 space-y-6">
          {posts.map((post) => (
            <li key={post.slug}>
              <Link
                href={`/blog/${post.slug}`}
                className="group grid gap-4 rounded-card border border-border/60 bg-card p-5 outline-none focus-visible:ring-2 focus-visible:ring-ring/60 card-lift sm:grid-cols-[160px_1fr]"
              >
                {post.coverImage && (
                  <div className="image-panel relative aspect-[4/3] overflow-hidden rounded-lg">
                    <Image src={post.coverImage} alt="" fill sizes="200px" className="object-cover" />
                  </div>
                )}
                <div>
                  <p className="text-xs text-muted-foreground">
                    {post.publishedAt ? post.publishedAt.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : ""}
                  </p>
                  <h2 className="mt-1 font-display text-lg font-semibold leading-snug group-hover:underline underline-offset-4">{post.title}</h2>
                  {post.excerpt && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{post.excerpt}</p>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
