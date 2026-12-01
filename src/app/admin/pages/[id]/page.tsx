import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getRow, T } from "@/lib/appwrite/tables";
import { mapSitePage } from "@/lib/appwrite/models";
import { ContentEditor } from "@/components/admin/content-editor";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Edit page" };

type Params = Promise<{ id: string }>;

export default async function EditSitePagePage({ params }: { params: Params }) {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const { id } = await params;
  const row = await getRow(T.sitePages, id);
  if (!row) notFound();
  const page = mapSitePage(row);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">{page.title}</h1>
        <Button asChild variant="outline">
          <Link href="/admin/pages">Back to pages</Link>
        </Button>
      </div>
      <ContentEditor
        kind="page"
        id={page.id}
        initial={{
          title: page.title,
          slug: page.slug,
          excerpt: "",
          body: page.body,
          coverImage: "",
          published: page.published,
          seoTitle: page.seoTitle ?? "",
          seoNoindex: page.seoNoindex,
          ogImage: page.ogImage ?? "",
          seoDescription: page.seoDescription ?? "",
        }}
      />
    </div>
  );
}
