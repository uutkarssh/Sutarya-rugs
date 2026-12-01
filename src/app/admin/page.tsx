import Link from "next/link";
import { Query } from "node-appwrite";
import { AlertTriangle, ArrowRight, IndianRupee, MessageSquareText, Package, ShoppingCart } from "lucide-react";

import { listRows, T } from "@/lib/appwrite/tables";
import { mapEnquiry, mapOrder, mapOrderItem, mapProduct, mapVariant } from "@/lib/appwrite/models";
import { getStoreSettings } from "@/lib/settings";
import { isAbandonedCheckout, isMerchantOrder, ORDER_STATUS_LABELS } from "@/lib/orders-status";
import { releaseExpiredReservations } from "@/lib/orders-reservations";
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

  // Lazy stock-reservation expiry sweep (cheap, bounded).
  await releaseExpiredReservations().catch(() => {});

  // Dashboard aggregates run in memory over the order tables (store scale:
  // hundreds to low-thousands of orders — same approach as admin filters).
  const [orderRows, enquiryRows, itemRows, variantRows, productRows] = await Promise.all([
    listRows(T.orders, [Query.orderDesc("$createdAt")]),
    listRows(T.enquiries, [Query.equal("status", "NEW")]),
    listRows(T.orderItems, []),
    listRows(T.productVariants, [Query.equal("isActive", true)]),
    listRows(T.products, []),
  ]);
  const allOrders = orderRows.map(mapOrder);
  const enquiries = enquiryRows.map(mapEnquiry);
  const items = itemRows.map(mapOrderItem);
  const variants = variantRows.map(mapVariant);
  const products = productRows.map(mapProduct);

  // Fix request 2 §2: ONLY real (paid) orders drive every dashboard number.
  // Abandoned checkouts are excluded everywhere.
  const merchantOrders = allOrders.filter(isMerchantOrder);
  const abandonedCount = allOrders.filter(isAbandonedCheckout).length;
  const notCancelled = merchantOrders.filter((o) => o.status !== "CANCELLED");
  const dayStart = istDayStart();
  const monthStart = istMonthStart();
  const todayOrders = notCancelled.filter((o) => o.createdAt >= dayStart).length;
  const monthOrders = notCancelled.filter((o) => o.createdAt >= monthStart).length;
  const todayRevenue = notCancelled.filter((o) => o.createdAt >= dayStart).reduce((sum, o) => sum + o.totalPaise, 0);
  const monthRevenue = notCancelled.filter((o) => o.createdAt >= monthStart).reduce((sum, o) => sum + o.totalPaise, 0);
  const pendingOrders = merchantOrders.filter((o) => ["CONFIRMED", "PROCESSING"].includes(o.status)).length;

  // Top products: quantity summed per product name (paid orders only).
  const merchantOrderIds = new Set(merchantOrders.map((o) => o.id));
  const qtyByName = new Map<string, number>();
  for (const item of items) {
    if (!merchantOrderIds.has(item.orderId)) continue;
    qtyByName.set(item.productName, (qtyByName.get(item.productName) ?? 0) + item.quantity);
  }
  const topProducts = [...qtyByName.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([productName, quantity]) => ({ productName, quantity }));

  const recentOrders = merchantOrders.slice(0, 6);

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const start = istDayStart(6 - i);
    const end = istDayStart(5 - i);
    const dayOrders = notCancelled.filter((o) => o.createdAt >= start && o.createdAt < end);
    return { count: dayOrders.length, revenue: dayOrders.reduce((sum, o) => sum + o.totalPaise, 0) };
  });
  const maxDayRevenue = Math.max(1, ...last7Days.map((d) => d.revenue));

  const stats = [
    { label: "Orders today", value: String(todayOrders), hint: `this month: ${monthOrders}`, icon: ShoppingCart, href: "/admin/orders" },
    { label: "Revenue today", value: formatPaise(todayRevenue), hint: `this month: ${formatPaise(monthRevenue)}`, icon: IndianRupee, href: "/admin/orders" },
    { label: "Pending orders", value: String(pendingOrders), hint: "awaiting action", icon: Package, href: "/admin/orders?status=CONFIRMED" },
    { label: "New enquiries", value: String(enquiries.length), hint: "custom / wholesale / contact", icon: MessageSquareText, href: "/admin/enquiries" },
  ];

  const lowStock = variants
    .filter((v) => v.stock <= settings.lowStockThreshold)
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 6)
    .map((v) => ({
      id: v.id,
      label: v.label,
      stock: v.stock,
      productName: products.find((p) => p.id === v.productId)?.name ?? v.sku,
    }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Orders and revenue in IST, PAID orders only (unpaid attempts excluded).
          {abandonedCount > 0 && (
            <> Unpaid attempts: <Link href="/admin/orders?view=abandoned" className="font-medium text-foreground underline underline-offset-4">{abandonedCount} abandoned checkout{abandonedCount === 1 ? "" : "s"}</Link></>
          )}
        </p>
      </div>

      <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Link key={stat.label} href={stat.href} className="min-w-0 rounded-card outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
            <Card className="h-full min-w-0 transition-colors hover:border-ink/25">
              <CardContent className="flex items-center gap-4 p-5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary">
                  <stat.icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xl font-semibold leading-tight">{stat.value}</p>
                  <p className="truncate text-sm text-muted-foreground">{stat.label}</p>
                  <p className="truncate text-xs text-muted-foreground">{stat.hint}</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="min-w-0">Revenue — last 7 days</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex h-40 items-end gap-2" role="img" aria-label={`Daily revenue for the last 7 days, maximum ${formatPaise(maxDayRevenue)}`}>
              {last7Days.map((day, i) => {
                const revenue = day.revenue;
                const height = Math.round((revenue / maxDayRevenue) * 100);
                return (
                  <div key={i} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                    <div
                      className="w-full rounded-t-md bg-terracotta/80"
                      style={{ height: `${Math.max(height, revenue > 0 ? 6 : 2)}%` }}
                      title={`${day.count} orders · ${formatPaise(revenue)}`}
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

        <Card className="min-w-0">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="min-w-0">Top products</CardTitle>
            <Button asChild variant="ghost" size="sm" className="shrink-0">
              <Link href="/admin/products">All products <ArrowRight className="size-4" aria-hidden="true" /></Link>
            </Button>
          </CardHeader>
          <CardContent>
            {topProducts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No sales yet.</p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {topProducts.map((product) => (
                  <li key={product.productName} className="flex min-w-0 items-center justify-between gap-3">
                    <span className="min-w-0 truncate">{product.productName}</span>
                    <Badge variant="secondary" className="shrink-0">{product.quantity} sold</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="min-w-0">Recent orders</CardTitle>
            <Button asChild variant="ghost" size="sm" className="shrink-0">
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

        <Card className="min-w-0">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="min-w-0">Low stock</CardTitle>
            <Button asChild variant="ghost" size="sm" className="shrink-0">
              <Link href="/admin/products?stock=low">
                <AlertTriangle className="size-4" aria-hidden="true" /> View all
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {lowStock.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing running low. Threshold: {settings.lowStockThreshold} units.</p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {lowStock.map((variant) => (
                  <li key={variant.id} className="flex min-w-0 items-center justify-between gap-3">
                    <span className="min-w-0 truncate">
                      {variant.productName}
                      <span className="text-muted-foreground"> · {variant.label}</span>
                    </span>
                    <Badge variant={variant.stock === 0 ? "destructive" : "warning"} className="shrink-0">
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
