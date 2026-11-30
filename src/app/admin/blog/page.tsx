import type { Metadata } from "next";
import Link from "next/link";
import { Query } from "node-appwrite";

import { listRows, T } from "@/lib/appwrite/tables";
import { mapBlogPost } from "@/lib/appwrite/models";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Blog" };

export default async function AdminBlogPage() {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const posts = (await listRows(T.blogPosts, [Query.orderDesc("$updatedAt")])).map(mapBlogPost);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Blog</h1>
          <p className="text-sm text-muted-foreground">{posts.length} posts</p>
        </div>
        <Button asChild>
          <Link href="/admin/blog/new">New post</Link>
        </Button>
      </div>

      <div className="rounded-card border border-border/60 bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Published</TableHead>
              <TableHead>Updated</TableHead>
              <TableHead className="text-right" aria-label="Row actions" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {posts.length === 0 && (
              <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">No posts yet.</TableCell></TableRow>
            )}
            {posts.map((post) => (
              <TableRow key={post.id}>
                <TableCell>
                  <Link href={`/admin/blog/${post.id}`} className="font-medium underline-offset-4 hover:underline">{post.title}</Link>
                  <span className="block text-xs text-muted-foreground">/{post.slug}</span>
                </TableCell>
                <TableCell>{post.published ? <Badge variant="success">Published</Badge> : <Badge variant="secondary">Draft</Badge>}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{post.publishedAt ? post.publishedAt.toLocaleDateString("en-IN") : "—"}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{post.updatedAt.toLocaleDateString("en-IN")}</TableCell>
                <TableCell className="text-right">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/blog/${post.slug}`} target="_blank" rel="noopener noreferrer">View</Link>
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
