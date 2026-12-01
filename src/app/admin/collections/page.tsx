import type { Metadata } from "next";
import { Query } from "node-appwrite";

import { listRows, T } from "@/lib/appwrite/tables";
import { mapCollection, mapProduct } from "@/lib/appwrite/models";
import { CollectionManager } from "@/components/admin/collection-manager";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Collections" };

export default async function AdminCollectionsPage() {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const [collectionRows, productRows] = await Promise.all([
    listRows(T.collections, [Query.orderAsc("sortOrder")]),
    listRows(T.products, []),
  ]);
  const collections = collectionRows.map(mapCollection);
  const products = productRows.map(mapProduct);

  const rows = collections.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    group: c.group,
    description: c.description ?? "",
    imageUrl: c.imageUrl ?? "",
    sortOrder: c.sortOrder,
    isActive: c.isActive,
    productCount: products.filter((p) => p.collectionId === c.id).length,
    seoTitle: c.seoTitle ?? "",
    seoDescription: c.seoDescription ?? "",
    seoNoindex: c.seoNoindex,
    ogImage: c.ogImage ?? "",
  }));

  return <CollectionManager rows={rows} />;
}
