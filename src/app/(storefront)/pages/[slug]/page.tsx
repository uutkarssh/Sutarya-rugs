import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Query } from "node-appwrite";

import { findRow, T } from "@/lib/appwrite/tables";
import { mapSitePage } from "@/lib/appwrite/models";
import { withData } from "@/lib/appwrite/client";
import { SafeMarkdown } from "@/components/storefront/safe-markdown";
import { siteUrl } from "@/lib/site";
import { findRedirectedSlug } from "@/lib/slug-redirects";

export const revalidate = 300;

type Params = Promise<{ slug: string }>;

async function getPage(slug: string) {
  return withData("pages.bySlug", null, async () => {
    const row = await findRow(T.sitePages, [Query.equal("slug", slug), Query.equal("published", true)]);
    return row ? mapSitePage(row) : null;
  });
}

/**
 * Parses the FAQ page's markdown into FAQPage structured data. Questions are
 * the bold lines (`**Question?**`); the answer is the paragraph that follows
 * (until the next blank line or heading). Section headings (`## Ordering`)
 * are grouping only and are skipped. Only questions that actually HAVE an
 * answer are included — no invented content.
 */
function faqJsonLd(body: string, slug: string) {
  const lines = body.split(/\r?\n/);
  const entries: { question: string; answer: string }[] = [];
  let currentQ: string | null = null;
  let currentA: string[] = [];
  const flush = () => {
    if (currentQ !== null) {
      const answer = currentA
        .join(" ")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // links → plain text
        .replace(/\*\*/g, "")
        .trim();
      if (answer) entries.push({ question: currentQ, answer });
    }
    currentQ = null;
    currentA = [];
  };
  for (const line of lines) {
    const trimmed = line.trim();
    const question = /^\*\*(.+?)\*\*$/.exec(trimmed);
    const heading = /^#{2,3}\s+/.test(trimmed);
    if (question) {
      flush();
      currentQ = question[1].trim();
    } else if (heading) {
      flush(); // section heading — grouping only
    } else if (currentQ !== null && trimmed !== "") {
      currentA.push(trimmed);
    } else if (currentQ !== null && trimmed === "" && currentA.length > 0) {
      flush();
    }
  }
  flush();
  if (entries.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: entries.map((e) => ({
      "@type": "Question",
      name: e.question,
      acceptedAnswer: { "@type": "Answer", text: e.answer },
    })),
    url: `${siteUrl}/pages/${slug}`,
  };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPage(slug);
  // notFound in metadata => true 404 for unknown/unpublished slugs. A known
  // OLD slug gets a permanent redirect.
  if (!page) {
    const redirected = await findRedirectedSlug(slug, "PAGE");
    if (redirected) permanentRedirect(`/pages/${redirected}`);
    notFound();
  }
  return {
    title: page.seoTitle ?? page.title,
    description: page.seoDescription ?? undefined,
    alternates: { canonical: `/pages/${page.slug}` },
    robots: page.seoNoindex ? { index: false, follow: true } : undefined,
    openGraph: {
      title: page.seoTitle ?? page.title,
      description: page.seoDescription ?? undefined,
      images: page.ogImage ? [{ url: page.ogImage }] : undefined,
    },
  };
}

/** DB-backed content pages (spec Section F): about, policies, FAQ, sitemap… */
export default async function ContentPage({ params }: { params: Params }) {
  const { slug } = await params;
  const page = await getPage(slug);
  if (!page) {
    const redirected = await findRedirectedSlug(slug, "PAGE");
    if (redirected) permanentRedirect(`/pages/${redirected}`);
    notFound();
  }

  const faqLd = slug === "faq" ? faqJsonLd(page.body, slug) : null;

  return (
    <article className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:py-16">
      {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />}
      <h1 className="font-display text-title font-medium tracking-tight sm:text-display">{page.title}</h1>
      <div className="mt-8">
        <SafeMarkdown>{page.body}</SafeMarkdown>
      </div>
    </article>
  );
}
