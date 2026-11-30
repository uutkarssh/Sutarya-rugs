import type { Metadata } from "next";
import Link from "next/link";
import { Query } from "node-appwrite";

import { listRows, T } from "@/lib/appwrite/tables";
import { mapCollection, mapImage, mapProduct, mapVariant } from "@/lib/appwrite/models";
import { getStoreSettings } from "@/lib/settings";
import { AdminProductTable } from "@/components/admin/product-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Products" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminProductsPage({ searchParams }: { searchParams: SearchParams }) {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : (sp[k] as string | undefined)) ?? "";
  const q = one("q").trim().toLowerCase();
  const collection = one("collection");
  const status = one("status") || "all";
  const stock = one("stock");
  const page = Math.max(1, Number(one("page")) || 1);
  const pageSize = 20;

  // Settings and every list query are independent — fetch them all in one
  // parallel batch so the page needs a single database round-trip depth.
  const [settings, collectionRows, productRows, variantRows, imageRows] = await Promise.all([
    getStoreSettings(),
    listRows(T.collections, [Query.orderAsc("sortOrder")]),
    listRows(T.products, [Query.orderDesc("$updatedAt")]),
    listRows(T.productVariants, []),
    listRows(T.productImages, [Query.equal("isPrimary", true)]),
  ]);
  const collections = collectionRows.map(mapCollection);
  const products = productRows.map(mapProduct);
  const variants = variantRows.map(mapVariant);
  const images = imageRows.map(mapImage);

  // Filter / paginate in memory (store scale is hundreds of products — the
  // same approach the storefront catalogue uses; keeps filters shareable).
  const filtered = products.filter((p) => {
    if (q !== "" && !p.name.toLowerCase().includes(q) && !p.slug.toLowerCase().includes(q)) return false;
    if (collection && collection !== "all" && p.collectionId !== collection) return false;
    if (status === "active" && !(p.isActive && p.archivedAt === null)) return false;
    if (status === "inactive" && !(p.isActive === false && p.archivedAt === null)) return false;
    if (status === "archived" && p.archivedAt === null) return false;
    if (stock === "low") {
      const productVariants = variants.filter((v) => v.productId === p.id);
      const low = productVariants.length > 0 && productVariants.every((v) => v.stock <= settings.lowStockThreshold);
      if (!low) return false;
    }
    return true;
  });
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pageProducts = filtered.slice((page - 1) * pageSize, page * pageSize);

  const collectionNameById = new Map(collections.map((c) => [c.id, c.name]));

  const rows = pageProducts.map((p) => {
    const productVariants = variants.filter((v) => v.productId === p.id);
    const primary = images.find((img) => img.productId === p.id);
    const totalStock = productVariants.reduce((sum, v) => sum + v.stock, 0);
    const minPrice = productVariants.length ? Math.min(...productVariants.map((v) => v.pricePaise)) : null;
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      collection: collectionNameById.get(p.collectionId) ?? "",
      imageUrl: primary?.url ?? null,
      imageAlt: primary?.alt ?? p.name,
      minPrice,
      totalStock,
      isActive: p.isActive,
      isArchived: p.archivedAt !== null,
      isFeatured: p.isFeatured,
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Products</h1>
          <p className="text-sm text-muted-foreground">{total} products</p>
        </div>
        <Button asChild>
          <Link href="/admin/products/new">New product</Link>
        </Button>
      </div>

      <form className="flex flex-wrap items-center gap-2" action="/admin/products">
        <Input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search name or slug…"
          className="w-full sm:w-64"
          aria-label="Search products"
        />
        <Select name="collection" defaultValue={collection}>
          <SelectTrigger className="w-full sm:w-48" aria-label="Filter by collection">
            <SelectValue placeholder="All collections" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All collections</SelectItem>
            {collections.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select name="status" defaultValue={status}>
          <SelectTrigger className="w-full sm:w-40" aria-label="Filter by status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
        <Select name="stock" defaultValue={stock || "all"}>
          <SelectTrigger className="w-full sm:w-40" aria-label="Filter by stock">
            <SelectValue placeholder="Stock" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any stock</SelectItem>
            <SelectItem value="low">Low stock</SelectItem>
          </SelectContent>
        </Select>
        <Button type="submit" variant="outline">Filter</Button>
      </form>

      <AdminProductTable
        rows={rows}
        page={page}
        totalPages={totalPages}
        buildPageHref={(p) => {
          const params = new URLSearchParams();
          if (q) params.set("q", q);
          if (collection && collection !== "all") params.set("collection", collection);
          if (status !== "all") params.set("status", status);
          if (stock === "low") params.set("stock", "low");
          if (p > 1) params.set("page", String(p));
          const qs = params.toString();
          return qs ? `/admin/products?${qs}` : "/admin/products";
        }}
      />
    </div>
  );
}
