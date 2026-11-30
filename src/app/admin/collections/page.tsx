import type { Metadata } from "next";

import { db } from "@/lib/db";
import { CollectionManager } from "@/components/admin/collection-manager";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Collections" };

export default async function AdminCollectionsPage() {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const collections = await db.collection.findMany({
    orderBy: { sortOrder: "asc" },
    include: { _count: { select: { products: true } } },
  });

  const rows = collections.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    group: c.group,
    description: c.description ?? "",
    imageUrl: c.imageUrl ?? "",
    sortOrder: c.sortOrder,
    isActive: c.isActive,
    productCount: c._count.products,
  }));

  return <CollectionManager rows={rows} />;
}
