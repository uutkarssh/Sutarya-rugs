import type { Metadata } from "next";

import { ContentEditor } from "@/components/admin/content-editor";

export const metadata: Metadata = { title: "New page" };

export default function NewSitePagePage() {
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-semibold">New content page</h1>
      <ContentEditor
        kind="page"
        id={null}
        initial={{ title: "", slug: "", excerpt: "", body: "", coverImage: "", published: true, seoTitle: "", seoDescription: "" }}
      />
    </div>
  );
}
