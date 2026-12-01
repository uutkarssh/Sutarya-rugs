import type { Metadata } from "next";

import { ContentEditor } from "@/components/admin/content-editor";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "New post" };

export default async function NewBlogPostPage() {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-semibold">New post</h1>
      <ContentEditor
        kind="blog"
        id={null}
        initial={{ title: "", slug: "", excerpt: "", body: "", coverImage: "", published: false, seoTitle: "", seoDescription: "", seoNoindex: false, ogImage: "" }}
      />
    </div>
  );
}
