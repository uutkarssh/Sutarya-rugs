"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Upload } from "lucide-react";
import { toast } from "sonner";

import { createCollection, deleteCollection, updateCollection } from "@/actions/admin/collections";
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
};

type FormState = {
  name: string;
  slug: string;
  group: "RUGS" | "HANDICRAFTS";
  description: string;
  imageUrl: string;
  sortOrder: string;
  isActive: boolean;
};

const emptyForm: FormState = {
  name: "",
  slug: "",
  group: "RUGS",
  description: "",
  imageUrl: "",
  sortOrder: "0",
  isActive: true,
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

      <div className="rounded-card border border-border/60 bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Collection</TableHead>
              <TableHead>Group</TableHead>
              <TableHead className="text-right">Products</TableHead>
              <TableHead className="text-right">Order</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right" aria-label="Row actions" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    {row.imageUrl ? (
                      <Image src={row.imageUrl} alt="" width={40} height={40} className="size-10 rounded-lg object-cover" />
                    ) : (
                      <span className="size-10 rounded-lg bg-secondary" aria-hidden="true" />
                    )}
                    <div>
                      <p className="font-medium">{row.name}</p>
                      <p className="text-xs text-muted-foreground">/{row.slug}</p>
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
