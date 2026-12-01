"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Copy, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { archiveProduct, deleteProduct, duplicateProduct, setProductsActive } from "@/actions/admin/products";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatPaise } from "@/lib/money";

export type AdminProductRow = {
  id: string;
  name: string;
  slug: string;
  collection: string;
  imageUrl: string | null;
  imageAlt: string;
  minPrice: number | null;
  totalStock: number;
  isActive: boolean;
  isArchived: boolean;
  isFeatured: boolean;
};

/**
 * Products table with bulk selection, row actions and pagination.
 *
 * Server-component safe: only serializable props cross the server→client
 * boundary. The pagination href is built here from `basePath` + `query`
 * (never pass a function prop from a server component — React refuses to
 * serialize functions, which 500s the page).
 */
export function AdminProductTable({
  rows,
  page,
  totalPages,
  basePath,
  query,
}: {
  rows: AdminProductRow[];
  page: number;
  totalPages: number;
  basePath: string;
  /** Active filter params (q, collection, status, stock) without `page`. */
  query: Record<string, string>;
}) {
  const router = useRouter();

  const buildPageHref = (targetPage: number) => {
    const params = new URLSearchParams(query);
    if (targetPage > 1) params.set("page", String(targetPage));
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const allSelected = rows.length > 0 && selected.size === rows.length;
  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)));
  };
  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  async function run(fn: () => Promise<{ ok: boolean; error?: string }>, busyKey: string) {
    setBusyId(busyKey);
    try {
      const result = await fn();
      if (result.ok) {
        toast.success("Done");
        setSelected(new Set());
        router.refresh();
      } else {
        toast.error(result.error ?? "Action failed");
      }
    } finally {
      setBusyId(null);
    }
  }

  async function bulk(active: boolean) {
    setBusyId("bulk");
    try {
      const result = await setProductsActive([...selected], active);
      if (result.ok) {
        toast.success(active ? "Products activated" : "Products deactivated");
        setSelected(new Set());
        router.refresh();
      } else {
        toast.error(result.error ?? "Action failed");
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3">
      {selected.size > 0 && (
        <div className="flex items-center gap-3 rounded-card border border-border bg-card p-3 text-sm" role="toolbar" aria-label="Bulk actions">
          <span className="font-medium">{selected.size} selected</span>
          <Button size="sm" variant="outline" disabled={busyId !== null} onClick={() => bulk(true)}>
            Activate
          </Button>
          <Button size="sm" variant="outline" disabled={busyId !== null} onClick={() => bulk(false)}>
            Deactivate
          </Button>
          {busyId === "bulk" && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        </div>
      )}

      <div className="rounded-card border border-border/60 bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={allSelected}
                  onCheckedChange={toggleAll}
                  aria-label="Select all products on this page"
                />
              </TableHead>
              <TableHead>Product</TableHead>
              <TableHead>Collection</TableHead>
              <TableHead className="text-right">Price from</TableHead>
              <TableHead className="text-right">Stock</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-10" aria-label="Row actions" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  No products match these filters.
                </TableCell>
              </TableRow>
            )}
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <Checkbox
                    checked={selected.has(row.id)}
                    onCheckedChange={() => toggleOne(row.id)}
                    aria-label={`Select ${row.name}`}
                  />
                </TableCell>
                <TableCell className="max-w-56">
                  <div className="flex items-center gap-3">
                    {row.imageUrl && (
                      <Image
                        src={row.imageUrl}
                        alt={row.imageAlt}
                        width={40}
                        height={40}
                        className="size-10 shrink-0 rounded-lg object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <Link
                        href={`/admin/products/${row.id}`}
                        className="block truncate font-medium underline-offset-4 hover:underline"
                      >
                        {row.name}
                      </Link>
                      <span className="block truncate text-xs text-muted-foreground">/{row.slug}</span>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">{row.collection}</TableCell>
                <TableCell className="text-right font-medium">
                  {row.minPrice !== null ? formatPaise(row.minPrice) : "—"}
                </TableCell>
                <TableCell className="text-right">
                  <span className={row.totalStock === 0 ? "font-medium text-destructive" : ""}>{row.totalStock}</span>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {row.isArchived ? (
                      <Badge variant="secondary">Archived</Badge>
                    ) : row.isActive ? (
                      <Badge variant="success">Active</Badge>
                    ) : (
                      <Badge variant="secondary">Inactive</Badge>
                    )}
                    {row.isFeatured && <Badge variant="terracotta">Featured</Badge>}
                  </div>
                </TableCell>
                <TableCell>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${row.name}`}>
                        {busyId === row.id ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : "⋯"}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem asChild>
                        <Link href={`/admin/products/${row.id}`}>Edit</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => run(() => duplicateProduct(row.id), row.id)}
                      >
                        <Copy className="size-4" aria-hidden="true" /> Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => run(() => archiveProduct(row.id, !row.isArchived), row.id)}
                      >
                        {row.isArchived ? (
                          <>
                            <ArchiveRestore className="size-4" aria-hidden="true" /> Unarchive
                          </>
                        ) : (
                          <>
                            <Archive className="size-4" aria-hidden="true" /> Archive
                          </>
                        )}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => {
                          if (window.confirm(`Delete “${row.name}” permanently? This only works if it has never been ordered.`)) {
                            run(() => deleteProduct(row.id), row.id);
                          }
                        }}
                      >
                        <Trash2 className="size-4" aria-hidden="true" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <nav aria-label="Products pagination" className="flex items-center justify-center gap-2 text-sm">
          {page > 1 && (
            <Button asChild variant="outline" size="sm">
              <Link href={buildPageHref(page - 1)} rel="prev">Previous</Link>
            </Button>
          )}
          <span className="text-muted-foreground">Page {page} of {totalPages}</span>
          {page < totalPages && (
            <Button asChild variant="outline" size="sm">
              <Link href={buildPageHref(page + 1)} rel="next">Next</Link>
            </Button>
          )}
        </nav>
      )}
    </div>
  );
}
