import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Query } from "node-appwrite";

import { findRow, T } from "@/lib/appwrite/tables";
import { mapSitePage } from "@/lib/appwrite/models";
import { withData } from "@/lib/appwrite/client";
import { SafeMarkdown } from "@/components/storefront/safe-markdown";

export const revalidate = 300;

type Params = Promise<{ slug: string }>;

async function getPage(slug: string) {
  return withData("pages.bySlug", null, async () => {
    const row = await findRow(T.sitePages, [Query.equal("slug", slug), Query.equal("published", true)]);
    return row ? mapSitePage(row) : null;
  });
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPage(slug);
  // notFound in metadata => true 404 for unknown/unpublished slugs.
  if (!page) notFound();
  return {
    title: page.seoTitle ?? page.title,
    description: page.seoDescription ?? undefined,
    alternates: { canonical: `/pages/${page.slug}` },
  };
}

/** DB-backed content pages (spec Section F): about, policies, FAQ, sitemap… */
export default async function ContentPage({ params }: { params: Params }) {
  const { slug } = await params;
  const page = await getPage(slug);
  if (!page) notFound();

  return (
    <article className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:py-16">
      <h1 className="font-display text-title font-medium tracking-tight sm:text-display">{page.title}</h1>
      <div className="mt-8">
        <SafeMarkdown>{page.body}</SafeMarkdown>
      </div>
    </article>
  );
}
