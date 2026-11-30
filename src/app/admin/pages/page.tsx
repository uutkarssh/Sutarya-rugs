import type { Metadata } from "next";
import Link from "next/link";
import { Query } from "node-appwrite";

import { listRows, T } from "@/lib/appwrite/tables";
import { mapSitePage } from "@/lib/appwrite/models";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Pages" };

export default async function AdminPagesPage() {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const pages = (await listRows(T.sitePages, [Query.orderDesc("$updatedAt")])).map(mapSitePage);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Content pages</h1>
          <p className="text-sm text-muted-foreground">{pages.length} pages · policies, about, FAQ…</p>
        </div>
        <Button asChild>
          <Link href="/admin/pages/new">New page</Link>
        </Button>
      </div>

      <div className="rounded-card border border-border/60 bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Page</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Updated</TableHead>
              <TableHead className="text-right" aria-label="Row actions" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {pages.map((page) => (
              <TableRow key={page.id}>
                <TableCell>
                  <Link href={`/admin/pages/${page.id}`} className="font-medium underline-offset-4 hover:underline">{page.title}</Link>
                  <span className="block text-xs text-muted-foreground">/pages/{page.slug}</span>
                </TableCell>
                <TableCell>{page.published ? <Badge variant="success">Published</Badge> : <Badge variant="secondary">Hidden</Badge>}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{page.updatedAt.toLocaleDateString("en-IN")}</TableCell>
                <TableCell className="text-right">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/pages/${page.slug}`} target="_blank" rel="noopener noreferrer">View</Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
