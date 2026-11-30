import type { Metadata } from "next";

import { ContentEditor } from "@/components/admin/content-editor";

export const metadata: Metadata = { title: "New post" };

export default function NewBlogPostPage() {
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-semibold">New post</h1>
      <ContentEditor
        kind="blog"
        id={null}
        initial={{ title: "", slug: "", excerpt: "", body: "", coverImage: "", published: false, seoTitle: "", seoDescription: "" }}
      />
    </div>
  );
}
