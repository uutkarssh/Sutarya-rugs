"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { saveBlogPost, saveSitePage } from "@/actions/admin/content";
import { SeoFields } from "@/components/admin/seo-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

/**
 * Markdown editor with live preview (spec Section J: blog and pages).
 * The preview renders with react-markdown WITHOUT raw-HTML enabled, so the
 * editor itself cannot inject HTML (XSS-safe by construction; sanitisation
 * note in Phase 8 security review).
 */
export function ContentEditor({
  kind,
  id,
  initial,
}: {
  kind: "blog" | "page";
  id: string | null;
  initial: {
    title: string;
    slug: string;
    excerpt: string;
    body: string;
    coverImage: string;
    published: boolean;
    seoTitle: string;
    seoDescription: string;
    seoNoindex: boolean;
    ogImage: string;
  };
}) {
  const router = useRouter();
  const [form, setForm] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);

  async function save() {
    if (form.title.trim().length < 2 || form.body.trim().length === 0) {
      toast.error("Title and body are required.");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        title: form.title,
        slug: form.slug,
        excerpt: form.excerpt,
        body: form.body,
        coverImage: form.coverImage,
        published: form.published,
        seoTitle: form.seoTitle,
        seoDescription: form.seoDescription,
        seoNoindex: form.seoNoindex,
        ogImage: form.ogImage,
      };
      const result =
        kind === "blog"
          ? await saveBlogPost(id, payload)
          : await saveSitePage(id, payload);
      if (result.ok) {
        toast.success(kind === "blog" ? "Post saved" : "Page saved");
        router.push(kind === "blog" ? "/admin/blog" : "/admin/pages");
        router.refresh();
      } else {
        toast.error(result.error ?? "Failed to save");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 rounded-card border border-border/60 bg-card p-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="ce-title">Title *</Label>
          <Input id="ce-title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} maxLength={160} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ce-slug">Slug (blank = from title)</Label>
          <Input id="ce-slug" value={form.slug} onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))} maxLength={90} />
        </div>
        {kind === "blog" && (
          <>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="ce-excerpt">Excerpt (one line)</Label>
              <Input id="ce-excerpt" value={form.excerpt} onChange={(e) => setForm((f) => ({ ...f, excerpt: e.target.value }))} maxLength={400} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="ce-cover">Cover image URL (optional)</Label>
              <Input id="ce-cover" value={form.coverImage} onChange={(e) => setForm((f) => ({ ...f, coverImage: e.target.value }))} placeholder="https://sgp.cloud.appwrite.io/… or /samples/…" />
            </div>
          </>
        )}
        <div className="flex items-center gap-3 sm:col-span-2">
          <Switch id="ce-published" checked={form.published} onCheckedChange={(v) => setForm((f) => ({ ...f, published: v }))} />
          <Label htmlFor="ce-published">Published (visible on the storefront)</Label>
        </div>
      </div>

      <div className="rounded-card border border-border/60 bg-card p-5">
        <p className="mb-4 text-sm font-semibold">SEO</p>
        <SeoFields
          path={`${kind === "blog" ? "/blog" : "/pages"}/${form.slug || form.title.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/[\s_]+/g, "-")}`}
          fallbackTitle={form.title}
          title={form.seoTitle}
          onTitleChange={(v) => setForm((f) => ({ ...f, seoTitle: v }))}
          description={form.seoDescription}
          onDescriptionChange={(v) => setForm((f) => ({ ...f, seoDescription: v }))}
          noindex={form.seoNoindex}
          onNoindexChange={(v) => setForm((f) => ({ ...f, seoNoindex: v }))}
          ogImage={form.ogImage}
          onOgImageChange={(v) => setForm((f) => ({ ...f, ogImage: v }))}
          ogImageHint={kind === "blog" ? "Blank = the cover image." : "Blank = the store default social image."}
        />
      </div>

      <Tabs defaultValue="write">
        <TabsList>
          <TabsTrigger value="write">Write</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
        </TabsList>
        <TabsContent value="write">
          <Textarea
            aria-label="Markdown body"
            value={form.body}
            onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
            className="min-h-96 font-mono text-sm"
            placeholder="Markdown supported: headings, lists, links, images…"
          />
        </TabsContent>
        <TabsContent value="preview">
          <div className="prose prose-sm max-w-none rounded-card border border-border/60 bg-card p-6">
            <Markdown remarkPlugins={[remarkGfm]}>{form.body || "_Nothing to preview yet._"}</Markdown>
          </div>
        </TabsContent>
      </Tabs>

      <div className="flex justify-end gap-3 rounded-card border border-border/60 bg-card p-4">
        <Button variant="outline" onClick={() => router.push(kind === "blog" ? "/admin/blog" : "/admin/pages")}>
          Cancel
        </Button>
        <Button onClick={save} disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {id ? "Save changes" : "Create"}
        </Button>
      </div>
    </div>
  );
}
