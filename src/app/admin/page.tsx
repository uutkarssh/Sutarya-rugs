import Link from "next/link";
import { AlertTriangle, ArrowRight, IndianRupee, MessageSquareText, Package, ShoppingCart } from "lucide-react";

import { db } from "@/lib/db";
import { getStoreSettings } from "@/lib/settings";
import { ORDER_STATUS_LABELS } from "@/lib/orders-status";
import { formatPaise } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata = { title: "Dashboard" };

function istDayStart(offsetDays = 0): Date {
  const now = new Date(Date.now() + 5.5 * 3600 * 1000);
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offsetDays, 0, 0, 0));
  return new Date(day.getTime() - 5.5 * 3600 * 1000);
}

function istMonthStart(): Date {
  const now = new Date(Date.now() + 5.5 * 3600 * 1000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 5.5 * 3600 * 1000);
}

export default async function AdminDashboardPage() {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const settings = await getStoreSettings();

  const paidOrCod = { status: { not: "CANCELLED" as const } };

  const [todayOrders, monthOrders, pendingOrders, newEnquiries, topProducts, recentOrders, last7Days] = await Promise.all([
    db.order.count({ where: { createdAt: { gte: istDayStart() }, ...paidOrCod } }),
    db.order.count({ where: { createdAt: { gte: istMonthStart() }, ...paidOrCod } }),
    db.order.count({ where: { status: { in: ["PENDING_PAYMENT", "CONFIRMED", "PROCESSING"] } } }),
    db.enquiry.count({ where: { status: "NEW" } }),
    db.orderItem.groupBy({
      by: ["productName"],
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 5,
    }),
    db.order.findMany({ orderBy: { createdAt: "desc" }, take: 6 }),
    Promise.all(
      Array.from({ length: 7 }, (_, i) => {
        const dayStart = istDayStart(6 - i);
        const dayEnd = istDayStart(5 - i);
        return db.order.aggregate({
          _count: { _all: true },
          _sum: { totalPaise: true },
          where: { createdAt: { gte: dayStart, lt: dayEnd }, status: { not: "CANCELLED" } },
        });
      }),
    ),
  ]);

  const todayRevenueAgg = await db.order.aggregate({ _sum: { totalPaise: true }, where: { createdAt: { gte: istDayStart() }, ...paidOrCod } });
  const monthRevenueAgg = await db.order.aggregate({ _sum: { totalPaise: true }, where: { createdAt: { gte: istMonthStart() }, ...paidOrCod } });

  const todayRevenue = todayRevenueAgg._sum?.totalPaise ?? 0;
  const monthRevenue = monthRevenueAgg._sum?.totalPaise ?? 0;
  const maxDayRevenue = Math.max(1, ...last7Days.map((d) => d._sum.totalPaise ?? 0));

  const stats = [
    { label: "Orders today", value: String(todayOrders), hint: `this month: ${monthOrders}`, icon: ShoppingCart, href: "/admin/orders" },
    { label: "Revenue today", value: formatPaise(todayRevenue), hint: `this month: ${formatPaise(monthRevenue)}`, icon: IndianRupee, href: "/admin/orders" },
    { label: "Pending orders", value: String(pendingOrders), hint: "awaiting action", icon: Package, href: "/admin/orders?status=CONFIRMED" },
    { label: "New enquiries", value: String(newEnquiries), hint: "custom / wholesale / contact", icon: MessageSquareText, href: "/admin/enquiries" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Orders and revenue in IST. Cancelled orders are excluded.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Link key={stat.label} href={stat.href} className="rounded-card outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
            <Card className="h-full transition-colors hover:border-ink/25">
              <CardContent className="flex items-center gap-4 p-5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary">
                  <stat.icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xl font-semibold leading-tight">{stat.value}</p>
                  <p className="text-sm text-muted-foreground">{stat.label}</p>
                  <p className="truncate text-xs text-muted-foreground">{stat.hint}</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Revenue — last 7 days</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex h-40 items-end gap-2" role="img" aria-label={`Daily revenue for the last 7 days, maximum ${formatPaise(maxDayRevenue)}`}>
              {last7Days.map((day, i) => {
                const revenue = day._sum.totalPaise ?? 0;
                const height = Math.round((revenue / maxDayRevenue) * 100);
                return (
                  <div key={i} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                    <div
                      className="w-full rounded-t-md bg-terracotta/80"
                      style={{ height: `${Math.max(height, revenue > 0 ? 6 : 2)}%` }}
                      title={`${day._count._all} orders · ${formatPaise(revenue)}`}
                    />
                    <span className="text-[10px] text-muted-foreground">
                      {new Date(istDayStart(6 - i)).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Top products</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/products">All products <ArrowRight className="size-4" aria-hidden="true" /></Link>
            </Button>
          </CardHeader>
          <CardContent>
            {topProducts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No sales yet.</p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {topProducts.map((product) => (
                  <li key={product.productName} className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate">{product.productName}</span>
                    <Badge variant="secondary">{product._sum.quantity ?? 0} sold</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Recent orders</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/orders">All orders <ArrowRight className="size-4" aria-hidden="true" /></Link>
            </Button>
          </CardHeader>
          <CardContent>
            {recentOrders.length === 0 ? (
              <p className="text-sm text-muted-foreground">No orders yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentOrders.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell>
                        <Link href={`/admin/orders/${order.id}`} className="font-medium underline-offset-4 hover:underline">
                          {order.orderNumber}
                        </Link>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{ORDER_STATUS_LABELS[order.status]}</TableCell>
                      <TableCell className="text-right font-medium">{formatPaise(order.totalPaise)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Low stock</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/products?stock=low">
                <AlertTriangle className="size-4" aria-hidden="true" /> View all
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <LowStockList threshold={settings.lowStockThreshold} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

async function LowStockList({ threshold }: { threshold: number }) {
  const variants = await db.productVariant.findMany({
    where: { stock: { lte: threshold }, isActive: true },
    include: { product: { select: { name: true } } },
    orderBy: { stock: "asc" },
    take: 6,
  });
  if (variants.length === 0) {
    return <p className="text-sm text-muted-foreground">Nothing running low. Threshold: {threshold} units.</p>;
  }
  return (
    <ul className="space-y-2.5 text-sm">
      {variants.map((variant) => (
        <li key={variant.id} className="flex items-center justify-between gap-3">
          <span className="min-w-0 truncate">
            {variant.product.name}
            <span className="text-muted-foreground"> · {variant.label}</span>
          </span>
          <Badge variant={variant.stock === 0 ? "destructive" : "warning"}>
            {variant.stock === 0 ? "Out of stock" : `${variant.stock} left`}
          </Badge>
        </li>
      ))}
    </ul>
  );
}
