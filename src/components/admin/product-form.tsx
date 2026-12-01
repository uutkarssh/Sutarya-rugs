"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { createProduct, updateProduct } from "@/actions/admin/products";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { WEAVE_TYPES, WEAVE_TYPE_LABELS, type WeaveType } from "@/lib/constants";
import { parseRupeeStringToPaise } from "@/lib/money";
import { cn } from "@/lib/utils";
import { setUnsavedChanges } from "@/lib/unsaved-changes";
import { SeoFields } from "@/components/admin/seo-fields";

export type ProductFormCollection = { id: string; name: string };

export type ProductFormInitial = {
  id: string;
  name: string;
  slug: string;
  collectionId: string;
  shortDescription: string;
  description: string;
  material: string;
  weaveType: WeaveType;
  origin: string;
  colors: string;
  tags: string;
  careInstructions: string;
  weightGrams: string;
  isActive: boolean;
  isFeatured: boolean;
  isNew: boolean;
  seoTitle: string;
  seoDescription: string;
  seoNoindex: boolean;
  ogImage: string;
  variants: {
    sku: string;
    label: string;
    widthCm: string;
    lengthCm: string;
    price: string;
    compareAt: string;
    stock: string;
  }[];
  images: { url: string; alt: string; isPrimary: boolean }[];
};

type VariantRow = ProductFormInitial["variants"][number];

const emptyVariant = (): VariantRow => ({
  sku: "",
  label: "",
  widthCm: "0",
  lengthCm: "0",
  price: "",
  compareAt: "",
  stock: "0",
});

const splitList = (value: string): string[] =>
  value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

/** Live slug for the SEO preview (mirrors the server's slugify output). */
const slugifyPreview = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

function FieldError({ error }: { error?: string }) {
  if (!error) return null;
  return <p className="text-xs font-medium text-destructive">{error}</p>;
}

/**
 * Tabbed product form (spec Section J): Basics, Variants & Pricing, Images,
 * Details, SEO. Client-side state; the server action re-validates
 * everything with Zod (never trusted).
 */
export function ProductForm({
  collections,
  initial,
}: {
  collections: ProductFormCollection[];
  initial?: ProductFormInitial;
}) {
  const router = useRouter();
  const isEdit = Boolean(initial);
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);

  const [name, setName] = React.useState(initial?.name ?? "");
  const [slug, setSlug] = React.useState(initial?.slug ?? "");
  const [collectionId, setCollectionId] = React.useState(initial?.collectionId ?? collections[0]?.id ?? "");
  const [shortDescription, setShortDescription] = React.useState(initial?.shortDescription ?? "");
  const [description, setDescription] = React.useState(initial?.description ?? "");
  const [material, setMaterial] = React.useState(initial?.material ?? "");
  const [weaveType, setWeaveType] = React.useState<WeaveType>(initial?.weaveType ?? "OTHER");
  const [origin, setOrigin] = React.useState(initial?.origin ?? "Bhadohi, Uttar Pradesh");
  const [colors, setColors] = React.useState(initial?.colors ?? "");
  const [tags, setTags] = React.useState(initial?.tags ?? "");
  const [careInstructions, setCareInstructions] = React.useState(initial?.careInstructions ?? "");
  const [weightGrams, setWeightGrams] = React.useState(initial?.weightGrams ?? "0");
  const [isActive, setIsActive] = React.useState(initial?.isActive ?? true);
  const [isFeatured, setIsFeatured] = React.useState(initial?.isFeatured ?? false);
  const [isNew, setIsNew] = React.useState(initial?.isNew ?? false);
  const [seoTitle, setSeoTitle] = React.useState(initial?.seoTitle ?? "");
  const [seoDescription, setSeoDescription] = React.useState(initial?.seoDescription ?? "");
  const [seoNoindex, setSeoNoindex] = React.useState(initial?.seoNoindex ?? false);
  const [ogImage, setOgImage] = React.useState(initial?.ogImage ?? "");
  const [variants, setVariants] = React.useState<VariantRow[]>(initial?.variants?.length ? initial.variants : [emptyVariant()]);

  const [images, setImages] = React.useState<ProductFormInitial["images"]>(initial?.images ?? []);
  const [uploading, setUploading] = React.useState(false);
  const [dragIndex, setDragIndex] = React.useState<number | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // ---- Controlled tab bar: one horizontally scrollable row (never wraps,
  // never pushes the active tab out) with the active tab scrolled into view.
  const [tab, setTab] = React.useState("basics");
  const tabsListRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const list = tabsListRef.current;
    if (!list) return;
    list.querySelector<HTMLElement>('[data-state="active"]')?.scrollIntoView({
      block: "nearest",
      inline: "center",
      behavior: "smooth",
    });
  }, [tab]);

  // ---- Unsaved-changes tracking: serialized form state vs the initial
  // snapshot. Drives the sticky bar warning, the sidebar nav guard and the
  // beforeunload prompt.
  const serializeState = React.useCallback(() => ({
    name, slug, collectionId, shortDescription, description, material, weaveType,
    origin, colors, tags, careInstructions, weightGrams, isActive, isFeatured,
    isNew, seoTitle, seoDescription, seoNoindex, ogImage, variants, images,
  }), [name, slug, collectionId, shortDescription, description, material, weaveType, origin, colors, tags, careInstructions, weightGrams, isActive, isFeatured, isNew, seoTitle, seoDescription, seoNoindex, ogImage, variants, images]);
  const initialSnapshot = React.useMemo(
    () => (initial ? JSON.stringify({
      name: initial.name, slug: initial.slug, collectionId: initial.collectionId,
      shortDescription: initial.shortDescription, description: initial.description,
      material: initial.material, weaveType: initial.weaveType, origin: initial.origin,
      colors: initial.colors, tags: initial.tags, careInstructions: initial.careInstructions,
      weightGrams: initial.weightGrams, isActive: initial.isActive, isFeatured: initial.isFeatured,
      isNew: initial.isNew, seoTitle: initial.seoTitle, seoDescription: initial.seoDescription,
      seoNoindex: initial.seoNoindex, ogImage: initial.ogImage,
      variants: initial.variants, images: initial.images,
    }) : JSON.stringify({
      name: "", slug: "", collectionId: collections[0]?.id ?? "", shortDescription: "",
      description: "", material: "", weaveType: "OTHER", origin: "Bhadohi, Uttar Pradesh",
      colors: "", tags: "", careInstructions: "", weightGrams: "0", isActive: true,
      isFeatured: false, isNew: false, seoTitle: "", seoDescription: "",
      seoNoindex: false, ogImage: "",
      variants: [emptyVariant()], images: [],
    })),
    // Snapshot of what the form was mounted with — never recompute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const dirty = React.useMemo(() => JSON.stringify(serializeState()) !== initialSnapshot, [serializeState, initialSnapshot]);

  React.useEffect(() => {
    setUnsavedChanges(dirty);
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const setVariant = (index: number, patch: Partial<VariantRow>) => {
    setVariants((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  async function handleUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const uploaded: ProductFormInitial["images"] = [];
      for (const file of Array.from(files).slice(0, 10 - images.length)) {
        const body = new FormData();
        body.set("file", file);
        body.set("bucket", "products");
        const res = await fetch("/api/uploads", { method: "POST", body });
        const json: { url?: string; error?: string } = await res.json().catch(() => ({}));
        if (!res.ok || !json.url) {
          toast.error(json.error ?? "Upload failed");
          continue;
        }
        uploaded.push({ url: json.url, alt: name || file.name.replace(/\.[a-z]+$/i, ""), isPrimary: false });
      }
      if (uploaded.length > 0) {
        setImages((prev) => {
          const next = [...prev, ...uploaded];
          // First image becomes primary when none is.
          if (!next.some((i) => i.isPrimary)) next[0].isPrimary = true;
          return next;
        });
        toast.success(`${uploaded.length} image(s) uploaded`);
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function reorderImages(from: number, to: number) {
    setImages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }

  async function onSubmit() {
    setBusy(true);
    setErrors({});
    setFormError(null);

    // Convert rupee strings to paise server-side expectations.
    const variantErrors: string[] = [];
    const parsedVariants = variants.map((v, i) => {
      const price = parseRupeeStringToPaise(v.price);
      const compareAt = v.compareAt.trim() === "" ? null : parseRupeeStringToPaise(v.compareAt);
      if (price === null) variantErrors.push(`Variant ${i + 1}: price is invalid`);
      if (v.compareAt.trim() !== "" && compareAt === null) variantErrors.push(`Variant ${i + 1}: compare-at price is invalid`);
      return {
        sku: v.sku.trim(),
        label: v.label.trim(),
        widthCm: Number(v.widthCm) || 0,
        lengthCm: Number(v.lengthCm) || 0,
        pricePaise: price ?? 0,
        compareAtPaise: compareAt,
        stock: Number(v.stock) || 0,
      };
    });
    if (variantErrors.length > 0) {
      setErrors({ variants: variantErrors[0] });
      setFormError(variantErrors[0]);
      setBusy(false);
      return;
    }

    const payload = {
      name,
      slug,
      collectionId,
      shortDescription,
      description,
      material,
      weaveType,
      origin,
      colors: splitList(colors),
      tags: splitList(tags),
      careInstructions,
      weightGrams: Number(weightGrams) || 0,
      isActive,
      isFeatured,
      isNew,
      seoTitle,
      seoDescription,
      seoNoindex,
      ogImage,
      variants: parsedVariants,
      images,
    };

    try {
      const result = isEdit && initial ? await updateProduct(initial.id, payload) : await createProduct(payload);
      if (result.ok) {
        setUnsavedChanges(false);
        toast.success(isEdit ? "Product updated" : "Product created", {
          description: "The storefront reflects the change immediately.",
        });
        router.push("/admin/products");
        router.refresh();
      } else {
        setErrors(result.fieldErrors ?? {});
        setFormError(result.error);
        toast.error(result.error);
      }
    } catch {
      setFormError("Something went wrong while saving. Please try again.");
      toast.error("Something went wrong while saving");
    } finally {
      setBusy(false);
    }
  }

  const inputCls = "h-10";

  return (
    <div className="space-y-6">
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList
          ref={tabsListRef}
          className="flex w-full min-w-0 items-center justify-start gap-1 overflow-x-auto rounded-xl bg-secondary p-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <TabsTrigger value="basics" className="flex-none">Basics</TabsTrigger>
          <TabsTrigger value="variants" className="flex-none">Variants & Pricing</TabsTrigger>
          <TabsTrigger value="images" className="flex-none">Images ({images.length})</TabsTrigger>
          <TabsTrigger value="details" className="flex-none">Details</TabsTrigger>
          <TabsTrigger value="seo" className="flex-none">SEO</TabsTrigger>
        </TabsList>

        {/* ---------- Basics ---------- */}
        <TabsContent value="basics" className="space-y-4 rounded-card border border-border/60 bg-card p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="pf-name">Product name *</Label>
              <Input id="pf-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={160} />
              <FieldError error={errors.name} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pf-slug">URL slug (blank = from name)</Label>
              <Input id="pf-slug" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="himalaya-wool-rug" maxLength={90} />
              <FieldError error={errors.slug} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="pf-collection">Collection *</Label>
              <select
                id="pf-collection"
                value={collectionId}
                onChange={(e) => setCollectionId(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <FieldError error={errors.collectionId} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pf-short">Short description (one line, shown on cards)</Label>
              <Input id="pf-short" value={shortDescription} onChange={(e) => setShortDescription(e.target.value)} maxLength={300} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pf-description">Description (markdown)</Label>
            <Textarea id="pf-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={6} />
          </div>
          <div className="flex flex-wrap gap-6 pt-2">
            <div className="flex items-center gap-3">
              <Switch id="pf-active" checked={isActive} onCheckedChange={setIsActive} />
              <Label htmlFor="pf-active">Active (visible on storefront)</Label>
            </div>
            <div className="flex items-center gap-3">
              <Switch id="pf-featured" checked={isFeatured} onCheckedChange={setIsFeatured} />
              <Label htmlFor="pf-featured">Featured</Label>
            </div>
            <div className="flex items-center gap-3">
              <Switch id="pf-new" checked={isNew} onCheckedChange={setIsNew} />
              <Label htmlFor="pf-new">New arrival</Label>
            </div>
          </div>
        </TabsContent>

        {/* ---------- Variants ---------- */}
        <TabsContent value="variants" className="space-y-4 rounded-card border border-border/60 bg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Every product needs at least one variant. Simple handicrafts get one variant labelled “One size”.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setVariants((rows) => [...rows, emptyVariant()])}
            >
              <Plus className="size-4" aria-hidden="true" /> Add variant
            </Button>
          </div>
          <FieldError error={errors.variants} />
          <div className="space-y-3">
            {variants.map((variant, i) => (
              <fieldset key={i} className="grid gap-3 rounded-xl border border-border/70 p-3 sm:grid-cols-2 lg:grid-cols-7 lg:items-end" aria-label={`Variant ${i + 1}`}>
                <div className="space-y-1">
                  <Label htmlFor={`v-sku-${i}`}>SKU *</Label>
                  <Input id={`v-sku-${i}`} className={inputCls} value={variant.sku} onChange={(e) => setVariant(i, { sku: e.target.value })} placeholder="SR-KILIM-01" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`v-label-${i}`}>Label *</Label>
                  <Input id={`v-label-${i}`} className={inputCls} value={variant.label} onChange={(e) => setVariant(i, { label: e.target.value })} placeholder="5 x 8 ft" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`v-price-${i}`}>Price (₹) *</Label>
                  <Input id={`v-price-${i}`} className={inputCls} inputMode="decimal" value={variant.price} onChange={(e) => setVariant(i, { price: e.target.value })} placeholder="4999" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`v-compare-${i}`}>Compare-at (₹)</Label>
                  <Input id={`v-compare-${i}`} className={inputCls} inputMode="decimal" value={variant.compareAt} onChange={(e) => setVariant(i, { compareAt: e.target.value })} placeholder="5999" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`v-stock-${i}`}>Stock *</Label>
                  <Input id={`v-stock-${i}`} className={inputCls} inputMode="numeric" value={variant.stock} onChange={(e) => setVariant(i, { stock: e.target.value.replace(/\D/g, "") })} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor={`v-w-${i}`}>W (cm)</Label>
                    <Input id={`v-w-${i}`} className={inputCls} inputMode="numeric" value={variant.widthCm} onChange={(e) => setVariant(i, { widthCm: e.target.value.replace(/\D/g, "") })} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`v-l-${i}`}>L (cm)</Label>
                    <Input id={`v-l-${i}`} className={inputCls} inputMode="numeric" value={variant.lengthCm} onChange={(e) => setVariant(i, { lengthCm: e.target.value.replace(/\D/g, "") })} />
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={`Remove variant ${i + 1}`}
                  disabled={variants.length <= 1}
                  onClick={() => setVariants((rows) => rows.filter((_, idx) => idx !== i))}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </fieldset>
            ))}
          </div>
        </TabsContent>

        {/* ---------- Images ---------- */}
        <TabsContent value="images" className="space-y-4 rounded-card border border-border/60 bg-card p-5">
          <div className="space-y-2">
            <input
              ref={fileInputRef}
              id="pf-images"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              onChange={(e) => handleUpload(e.target.files)}
            />
            <Button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploading || images.length >= 10}>
              {uploading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Upload className="size-4" aria-hidden="true" />}
              Upload images
            </Button>
            <p className="text-xs leading-relaxed text-muted-foreground">
              JPEG, PNG or WebP · up to 5 MB each · {images.length}/10 uploaded · drag a photo to reorder, or use the arrow buttons
            </p>
          </div>
          <FieldError error={errors.images} />
          {images.length === 0 ? (
            <p className="rounded-xl border border-dashed border-sand-deep p-8 text-center text-sm text-muted-foreground">
              No images yet. Products without images show a plain tinted panel on the storefront.
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {images.map((image, i) => (
                <li
                  key={`${image.url}-${i}`}
                  draggable
                  onDragStart={() => setDragIndex(i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null && dragIndex !== i) reorderImages(dragIndex, i);
                    setDragIndex(null);
                  }}
                  onDragEnd={() => setDragIndex(null)}
                  className={cn(
                    "space-y-2 rounded-xl border border-border/70 bg-background p-2",
                    dragIndex === i && "opacity-50",
                  )}
                >
                  <div className="relative aspect-square overflow-hidden rounded-lg">
                    <Image src={image.url} alt={image.alt || "Product image"} fill sizes="200px" className="object-cover" />
                  </div>
                  <Input
                    aria-label={`Alt text for image ${i + 1}`}
                    value={image.alt}
                    onChange={(e) => setImages((prev) => prev.map((img, idx) => (idx === i ? { ...img, alt: e.target.value } : img)))}
                    placeholder="Alt text (describe the photo)"
                    className="h-8 w-full text-xs"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      className="size-7"
                      aria-label={`Move image ${i + 1} up`}
                      disabled={i === 0}
                      onClick={() => reorderImages(i, i - 1)}
                    >
                      <ChevronUp className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      className="size-7"
                      aria-label={`Move image ${i + 1} down`}
                      disabled={i === images.length - 1}
                      onClick={() => reorderImages(i, i + 1)}
                    >
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                    </Button>
                    {image.isPrimary ? (
                      <Badge variant="terracotta" className="ml-auto">Primary</Badge>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="ml-auto h-7 px-2 text-xs"
                        onClick={() => setImages((prev) => prev.map((img, idx) => ({ ...img, isPrimary: idx === i })))}
                      >
                        Make primary
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      className="size-7 shrink-0 text-destructive"
                      aria-label={`Remove image ${i + 1}`}
                      onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        {/* ---------- Details ---------- */}
        <TabsContent value="details" className="space-y-4 rounded-card border border-border/60 bg-card p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="pf-material">Material</Label>
              <Input id="pf-material" value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="Wool" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pf-weave">Weave type</Label>
              <select
                id="pf-weave"
                value={weaveType}
                onChange={(e) => setWeaveType(e.target.value as WeaveType)}
                className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                {WEAVE_TYPES.map((w) => (
                  <option key={w} value={w}>
                    {WEAVE_TYPE_LABELS[w]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="pf-origin">Origin</Label>
              <Input id="pf-origin" value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="Bhadohi, Uttar Pradesh" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pf-weight">Shipping weight (grams)</Label>
              <Input id="pf-weight" inputMode="numeric" value={weightGrams} onChange={(e) => setWeightGrams(e.target.value.replace(/\D/g, ""))} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="pf-colors">Colours (comma separated)</Label>
              <Input id="pf-colors" value={colors} onChange={(e) => setColors(e.target.value)} placeholder="Ivory, Indigo" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pf-tags">Tags (comma separated)</Label>
              <Input id="pf-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="wool, hand-knotted, living room" />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pf-care">Care instructions</Label>
            <Textarea id="pf-care" value={careInstructions} onChange={(e) => setCareInstructions(e.target.value)} rows={3} />
          </div>
        </TabsContent>

        {/* ---------- SEO ---------- */}
        <TabsContent value="seo" className="space-y-4 rounded-card border border-border/60 bg-card p-5">
          <SeoFields
            path={`/products/${slug || slugifyPreview(name)}`}
            fallbackTitle={name}
            title={seoTitle}
            onTitleChange={setSeoTitle}
            description={seoDescription}
            onDescriptionChange={setSeoDescription}
            noindex={seoNoindex}
            onNoindexChange={setSeoNoindex}
            ogImage={ogImage}
            onOgImageChange={setOgImage}
            ogImageHint="Blank = the product's first photo. Uploaded images and any public https://… URL work."
          />
        </TabsContent>
      </Tabs>

      {/* Sticky action bar — always reachable on phones (sticky bottom +
          safe-area padding), warns about unsaved changes before leaving. */}
      <div className="sticky bottom-3 z-30 mt-2 flex flex-wrap items-center justify-end gap-3 rounded-card border border-border/60 bg-card/95 p-4 shadow-lg backdrop-blur">
        {dirty && (
          <p className="mr-auto max-w-full text-xs font-medium text-amber-700 sm:max-w-md sm:text-sm">
            You have unsaved changes.
          </p>
        )}
        {formError && !dirty && <p className="mr-auto max-w-full text-sm font-medium text-destructive sm:max-w-md">{formError}</p>}
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            if (!dirty || window.confirm("Discard unsaved changes?")) {
              setUnsavedChanges(false);
              router.push("/admin/products");
            }
          }}
        >
          Cancel
        </Button>
        <Button type="button" onClick={onSubmit} disabled={busy || name.trim().length < 2}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {isEdit ? "Save changes" : "Create product"}
        </Button>
      </div>
    </div>
  );
}
