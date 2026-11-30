import Link from "next/link";
import { AlertTriangle, ArrowRight, Package, PanelsTopLeft } from "lucide-react";

import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/settings";
import { formatPaise } from "@/lib/money";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Dashboard" };

export default async function AdminDashboardPage() {
  const settings = await getStoreSettings();
  const lowStockThreshold = settings.lowStockThreshold;

  const [productCount, activeCount, collectionCount, lowStock, recentProducts] = await Promise.all([
    db.product.count(),
    db.product.count({ where: { isActive: true } }),
    db.collection.count(),
    db.productVariant.findMany({
      where: { stock: { lte: lowStockThreshold }, isActive: true },
      include: { product: { select: { name: true, slug: true } } },
      orderBy: { stock: "asc" },
      take: 8,
    }),
    db.product.findMany({
      orderBy: { updatedAt: "desc" },
      take: 6,
      include: { variants: { orderBy: { pricePaise: "asc" }, take: 1 }, collection: { select: { name: true } } },
    }),
  ]);

  const stats = [
    { label: "Products", value: String(productCount), hint: `${activeCount} active`, icon: Package, href: "/admin/products" },
    { label: "Collections", value: String(collectionCount), hint: "Rugs + handicrafts", icon: PanelsTopLeft, href: "/admin/collections" },
    { label: "Low stock", value: String(lowStock.length), hint: `≤ ${lowStockThreshold} left`, icon: AlertTriangle, href: "/admin/products?stock=low" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Catalogue overview. Orders and revenue arrive with Phase 6.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <Link key={stat.label} href={stat.href} className="rounded-card outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
            <Card className="h-full transition-colors hover:border-ink/25">
              <CardContent className="flex items-center gap-4 p-5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground">
                  <stat.icon className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-2xl font-semibold leading-tight">{stat.value}</p>
                  <p className="text-sm text-muted-foreground">
                    {stat.label} · <span className="text-xs">{stat.hint}</span>
                  </p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Recently edited products</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/products">
                All products <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Collection</TableHead>
                  <TableHead className="text-right">From</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentProducts.map((product) => (
                  <TableRow key={product.id}>
                    <TableCell>
                      <Link href={`/admin/products/${product.id}`} className="font-medium underline-offset-4 hover:underline outline-none focus-visible:ring-2 focus-visible:ring-ring/60 rounded-sm">
                        {product.name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{product.collection.name}</TableCell>
                    <TableCell className="text-right font-medium">
                      {product.variants[0] ? formatPaise(product.variants[0].pricePaise) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Low stock alerts</CardTitle>
          </CardHeader>
          <CardContent>
            {lowStock.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing running low. Threshold is {lowStockThreshold} units.</p>
            ) : (
              <ul className="space-y-3">
                {lowStock.map((variant) => (
                  <li key={variant.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate">
                      <Link href={`/admin/products/${variant.productId}`} className="font-medium underline-offset-4 hover:underline">
                        {variant.product.name}
                      </Link>
                      <span className="text-muted-foreground"> · {variant.label}</span>
                    </span>
                    <Badge variant={variant.stock === 0 ? "destructive" : "warning"}>
                      {variant.stock === 0 ? "Out of stock" : `${variant.stock} left`}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
