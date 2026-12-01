import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getRow, T } from "@/lib/appwrite/tables";
import { mapBlogPost } from "@/lib/appwrite/models";
import { ContentEditor } from "@/components/admin/content-editor";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Edit post" };

type Params = Promise<{ id: string }>;

export default async function EditBlogPostPage({ params }: { params: Params }) {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const { id } = await params;
  const row = await getRow(T.blogPosts, id);
  if (!row) notFound();
  const post = mapBlogPost(row);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">{post.title}</h1>
        <Button asChild variant="outline">
          <Link href="/admin/blog">Back to blog</Link>
        </Button>
      </div>
      <ContentEditor
        kind="blog"
        id={post.id}
        initial={{
          title: post.title,
          slug: post.slug,
          excerpt: post.excerpt ?? "",
          body: post.body,
          coverImage: post.coverImage ?? "",
          published: post.published,
          seoTitle: post.seoTitle ?? "",
          seoNoindex: post.seoNoindex,
          ogImage: post.ogImage ?? "",
          seoDescription: post.seoDescription ?? "",
        }}
      />
    </div>
  );
}
