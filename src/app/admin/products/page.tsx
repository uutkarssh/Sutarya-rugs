import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";

import { db } from "@/lib/db";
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
  const q = one("q").trim();
  const collection = one("collection");
  const status = one("status") || "all";
  const stock = one("stock");
  const page = Math.max(1, Number(one("page")) || 1);
  const pageSize = 20;

  const settings = await getStoreSettings();
  const collections = await db.collection.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } });

  const where: Prisma.ProductWhereInput = {
    AND: [
      q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { slug: { contains: q, mode: "insensitive" } }] } : {},
      collection ? { collectionId: collection } : {},
      status === "active" ? { isActive: true, archivedAt: null } : {},
      status === "inactive" ? { isActive: false, archivedAt: null } : {},
      status === "archived" ? { archivedAt: { not: null } } : {},
      stock === "low"
        ? { variants: { some: { stock: { lte: settings.lowStockThreshold } } } }
        : {},
    ],
  };

  const [products, total] = await Promise.all([
    db.product.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        collection: { select: { name: true } },
        variants: { select: { pricePaise: true, stock: true } },
        images: { where: { isPrimary: true }, take: 1, select: { url: true, alt: true } },
      },
    }),
    db.product.count({ where }),
  ]);

  const rows = products.map((p) => {
    const totalStock = p.variants.reduce((sum, v) => sum + v.stock, 0);
    const minPrice = p.variants.length ? Math.min(...p.variants.map((v) => v.pricePaise)) : null;
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      collection: p.collection.name,
      imageUrl: p.images[0]?.url ?? null,
      imageAlt: p.images[0]?.alt ?? p.name,
      minPrice,
      totalStock,
      isActive: p.isActive,
      isArchived: p.archivedAt !== null,
      isFeatured: p.isFeatured,
    };
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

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
