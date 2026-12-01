"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { createCollection, deleteCollection, updateCollection } from "@/actions/admin/collections";
import { SeoFields } from "@/components/admin/seo-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type CollectionRow = {
  id: string;
  name: string;
  slug: string;
  group: "RUGS" | "HANDICRAFTS";
  description: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
  seoTitle: string;
  seoDescription: string;
  seoNoindex: boolean;
  ogImage: string;
};

type FormState = {
  name: string;
  slug: string;
  group: "RUGS" | "HANDICRAFTS";
  description: string;
  imageUrl: string;
  sortOrder: string;
  isActive: boolean;
  seoTitle: string;
  seoDescription: string;
  seoNoindex: boolean;
  ogImage: string;
};

const emptyForm: FormState = {
  name: "",
  slug: "",
  group: "RUGS",
  description: "",
  imageUrl: "",
  sortOrder: "0",
  isActive: true,
  seoTitle: "",
  seoDescription: "",
  seoNoindex: false,
  ogImage: "",
};

/** Collections CRUD (spec Section J): image, order, active flag. */
export function CollectionManager({ rows }: { rows: CollectionRow[] }) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<FormState>(emptyForm);
  const [busy, setBusy] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setDialogOpen(true);
  }

  function openEdit(row: CollectionRow) {
    setEditingId(row.id);
    setForm({
      name: row.name,
      slug: row.slug,
      group: row.group,
      description: row.description,
      imageUrl: row.imageUrl,
      sortOrder: String(row.sortOrder),
      isActive: row.isActive,
      seoTitle: row.seoTitle,
      seoDescription: row.seoDescription,
      seoNoindex: row.seoNoindex,
      ogImage: row.ogImage,
    });
    setDialogOpen(true);
  }

  async function uploadImage(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("bucket", "products");
      const res = await fetch("/api/uploads", { method: "POST", body });
      const json: { url?: string; error?: string } = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) {
        toast.error(json.error ?? "Upload failed");
        return;
      }
      setForm((f) => ({ ...f, imageUrl: json.url! }));
      toast.success("Image uploaded");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function save() {
    if (form.name.trim().length < 2) {
      toast.error("Collection name is required");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: form.name,
        slug: form.slug,
        group: form.group,
        description: form.description,
        imageUrl: form.imageUrl,
        sortOrder: Number(form.sortOrder) || 0,
        isActive: form.isActive,
        seoTitle: form.seoTitle,
        seoDescription: form.seoDescription,
        seoNoindex: form.seoNoindex,
        ogImage: form.ogImage,
      };
      const result = editingId ? await updateCollection(editingId, payload) : await createCollection(payload);
      if (result.ok) {
        toast.success(editingId ? "Collection updated" : "Collection created");
        setDialogOpen(false);
        router.refresh();
      } else {
        toast.error(result.error);
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: CollectionRow) {
    if (!window.confirm(`Delete collection “${row.name}”?`)) return;
    const result = await deleteCollection(row.id);
    if (result.ok) {
      toast.success("Collection deleted");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Collections</h1>
          <p className="text-sm text-muted-foreground">{rows.length} collections · edits appear on the storefront immediately</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="size-4" aria-hidden="true" /> New collection
        </Button>
      </div>

      {/* Mobile: stacked card rows (a table cannot fit 390px — names and
          badges overlapped). Each card carries every column's data. */}
      <ul className="space-y-3 md:hidden">
        {rows.map((row) => (
          <li key={row.id} className="rounded-card border border-border/60 bg-card p-4">
            <div className="flex items-start gap-3">
              {row.imageUrl ? (
                <Image src={row.imageUrl} alt="" width={48} height={48} className="size-12 shrink-0 rounded-lg object-cover" />
              ) : (
                <span className="size-12 shrink-0 rounded-lg bg-secondary" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-0 break-words font-medium leading-snug">{row.name}</p>
                  {row.isActive ? <Badge variant="success">Active</Badge> : <Badge variant="secondary">Hidden</Badge>}
                </div>
                <p className="mt-0.5 break-all text-xs text-muted-foreground">/{row.slug}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant="outline">{row.group === "RUGS" ? "Rugs" : "Handicrafts"}</Badge>
                  <span className="text-muted-foreground">{row.productCount} products</span>
                  <span className="text-muted-foreground">· order {row.sortOrder}</span>
                </div>
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <Button variant="outline" size="sm" className="flex-1" onClick={() => openEdit(row)}>
                <Pencil className="size-3.5" aria-hidden="true" /> Edit
              </Button>
              <Button variant="outline" size="sm" className="flex-1 text-destructive" onClick={() => remove(row)}>
                <Trash2 className="size-3.5" aria-hidden="true" /> Delete
              </Button>
            </div>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="rounded-card border border-dashed border-sand-deep p-8 text-center text-sm text-muted-foreground">
            No collections yet.
          </li>
        )}
      </ul>

      {/* Desktop: proper table with fixed column widths + ellipsis. */}
      <div className="hidden rounded-card border border-border/60 bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[34%]">Collection</TableHead>
              <TableHead className="w-[14%]">Group</TableHead>
              <TableHead className="w-[10%] text-right">Products</TableHead>
              <TableHead className="w-[10%] text-right">Order</TableHead>
              <TableHead className="w-[12%]">Status</TableHead>
              <TableHead className="w-[20%] text-right" aria-label="Row actions" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="max-w-0">
                  <div className="flex items-center gap-3">
                    {row.imageUrl ? (
                      <Image src={row.imageUrl} alt="" width={40} height={40} className="size-10 shrink-0 rounded-lg object-cover" />
                    ) : (
                      <span className="size-10 shrink-0 rounded-lg bg-secondary" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-medium">{row.name}</p>
                      <p className="truncate text-xs text-muted-foreground">/{row.slug}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">{row.group === "RUGS" ? "Rugs" : "Handicrafts"}</TableCell>
                <TableCell className="text-right">{row.productCount}</TableCell>
                <TableCell className="text-right">{row.sortOrder}</TableCell>
                <TableCell>
                  {row.isActive ? <Badge variant="success">Active</Badge> : <Badge variant="secondary">Hidden</Badge>}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => openEdit(row)}>
                      Edit
                    </Button>
                    <Button variant="outline" size="sm" className="text-destructive" onClick={() => remove(row)}>
                      Delete
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">No collections yet.</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit collection" : "New collection"}</DialogTitle>
            <DialogDescription>
              Collections organise the storefront navigation. Deleting is blocked while products belong to a collection.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="cf-name">Name *</Label>
                <Input id="cf-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cf-slug">Slug (blank = from name)</Label>
                <Input id="cf-slug" value={form.slug} onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="cf-group">Group</Label>
                <select
                  id="cf-group"
                  value={form.group}
                  onChange={(e) => setForm((f) => ({ ...f, group: e.target.value as "RUGS" | "HANDICRAFTS" }))}
                  className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  <option value="RUGS">Rugs</option>
                  <option value="HANDICRAFTS">Handicrafts</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="cf-sort">Sort order</Label>
                <Input
                  id="cf-sort"
                  inputMode="numeric"
                  value={form.sortOrder}
                  onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value.replace(/\D/g, "") }))}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cf-desc">Description</Label>
              <Input id="cf-desc" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cf-image">Tile image</Label>
              <div className="flex items-center gap-3">
                {form.imageUrl && <Image src={form.imageUrl} alt="" width={48} height={48} className="size-12 rounded-lg object-cover" />}
                <input
                  ref={fileInputRef}
                  id="cf-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => uploadImage(e.target.files?.[0])}
                />
                <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                  {uploading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Upload className="size-4" aria-hidden="true" />}
                  Upload image
                </Button>
                {form.imageUrl && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setForm((f) => ({ ...f, imageUrl: "" }))}>
                    Remove
                  </Button>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Switch id="cf-active" checked={form.isActive} onCheckedChange={(v) => setForm((f) => ({ ...f, isActive: v }))} />
              <Label htmlFor="cf-active">Active (shown in navigation)</Label>
            </div>
            <div className="space-y-2 border-t border-border pt-4">
              <p className="text-sm font-semibold">SEO</p>
              <SeoFields
                path={`/collections/${form.slug || form.name.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/[\s_]+/g, "-")}`}
                fallbackTitle={form.name}
                title={form.seoTitle}
                onTitleChange={(v) => setForm((f) => ({ ...f, seoTitle: v }))}
                description={form.seoDescription}
                onDescriptionChange={(v) => setForm((f) => ({ ...f, seoDescription: v }))}
                noindex={form.seoNoindex}
                onNoindexChange={(v) => setForm((f) => ({ ...f, seoNoindex: v }))}
                ogImage={form.ogImage}
                onOgImageChange={(v) => setForm((f) => ({ ...f, ogImage: v }))}
                ogImageHint="Blank = the collection tile image."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {editingId ? "Save changes" : "Create collection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
