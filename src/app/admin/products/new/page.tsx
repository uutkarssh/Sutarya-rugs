import type { Metadata } from "next";
import Link from "next/link";

import { Query } from "node-appwrite";

import { listRows, T } from "@/lib/appwrite/tables";
import { mapCollection } from "@/lib/appwrite/models";
import { ProductForm } from "@/components/admin/product-form";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "New product" };

export default async function NewProductPage() {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const collections = (await listRows(T.collections, [Query.orderAsc("sortOrder")]))
    .map(mapCollection)
    .map((c) => ({ id: c.id, name: c.name }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">New product</h1>
          <p className="text-sm text-muted-foreground">Create a product with at least one variant.</p>
        </div>
        <Button asChild variant="outline">
          <Link href="/admin/products">Back to products</Link>
        </Button>
      </div>
      {collections.length === 0 ? (
        <p className="rounded-card border border-dashed border-sand-deep bg-card p-8 text-sm text-muted-foreground">
          Create a collection first — products live inside collections.
        </p>
      ) : (
        <ProductForm collections={collections} />
      )}
    </div>
  );
}
