import type { Metadata } from "next";

import { ContentEditor } from "@/components/admin/content-editor";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "New page" };

export default async function NewSitePagePage() {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-semibold">New content page</h1>
      <ContentEditor
        kind="page"
        id={null}
        initial={{ title: "", slug: "", excerpt: "", body: "", coverImage: "", published: true, seoTitle: "", seoDescription: "", seoNoindex: false, ogImage: "" }}
      />
    </div>
  );
}
