"use client";

import * as React from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

/**
 * Shared SEO fields with a live Google-style preview (Fix request 2 §6.9).
 * Used by the product form, the collection dialog and the content editor —
 * one component, one consistent preview.
 */
export function SeoFields({
  path,
  fallbackTitle,
  title,
  onTitleChange,
  description,
  onDescriptionChange,
  noindex,
  onNoindexChange,
  ogImage,
  onOgImageChange,
  ogImageHint,
}: {
  /** Clean canonical path for the preview URL, e.g. "/products/himalaya-…". */
  path: string;
  /** Preview fallback (the entity name) when the SEO title is blank. */
  fallbackTitle: string;
  title: string;
  onTitleChange: (value: string) => void;
  description: string;
  onDescriptionChange: (value: string) => void;
  noindex: boolean;
  onNoindexChange: (value: boolean) => void;
  ogImage: string;
  onOgImageChange: (value: string) => void;
  ogImageHint?: string;
}) {
  const previewTitle = (title || fallbackTitle).slice(0, 60);
  const previewDesc = (description || "Add an SEO description to control this snippet in search results.").slice(0, 160);
  const domain = typeof window !== "undefined" ? window.location.host : "sutarya-rugs.vercel.app";

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="seo-title">SEO title (blank = {fallbackTitle ? "name" : "auto"})</Label>
        <Input id="seo-title" value={title} onChange={(e) => onTitleChange(e.target.value)} maxLength={200} />
        <p className="text-xs leading-relaxed text-muted-foreground">
          Aim for 50–60 characters. Shown as the blue link in Google.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="seo-description">SEO description</Label>
        <Textarea
          id="seo-description"
          value={description}
          onChange={(e) => onDescriptionChange(e.target.value)}
          rows={3}
          maxLength={320}
        />
        <p className="text-xs leading-relaxed text-muted-foreground">
          Aim for 120–160 characters. Shown as the grey snippet under the blue link.
        </p>
      </div>

      {/* Google-style live preview */}
      <div className="space-y-1.5 rounded-xl border border-border/70 bg-background p-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Search preview</p>
        <div className="rounded-lg bg-white p-3 shadow-sm">
          <p className="truncate text-xs text-[#4d5156]">
            {domain} <span className="text-[#202124]">{path}</span>
          </p>
          <p className="mt-0.5 truncate text-lg leading-snug text-[#1a0dab]">{previewTitle}</p>
          <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-[#4d5156]">{previewDesc}</p>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="seo-og-image">Social share image (OG image URL)</Label>
        <Input
          id="seo-og-image"
          value={ogImage}
          onChange={(e) => onOgImageChange(e.target.value)}
          placeholder="https://… (blank = first product photo / store default)"
          maxLength={2048}
        />
        {ogImageHint && <p className="text-xs leading-relaxed text-muted-foreground">{ogImageHint}</p>}
      </div>

      <div className="flex items-center gap-3">
        <Switch id="seo-noindex" checked={noindex} onCheckedChange={onNoindexChange} />
        <Label htmlFor="seo-noindex">
          Hide from search engines (noindex)
          <span className="block text-xs font-normal leading-relaxed text-muted-foreground">
            The page stays live and linkable but is excluded from the sitemap and asks search engines not to index it.
          </span>
        </Label>
      </div>
    </div>
  );
}
