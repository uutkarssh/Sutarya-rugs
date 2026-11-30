import type { Metadata } from "next";
import Link from "next/link";
import { Query } from "node-appwrite";

import { listRows, T } from "@/lib/appwrite/tables";
import { mapOrder, mapOrderItem } from "@/lib/appwrite/models";
import { ORDER_STATUS_LABELS } from "@/lib/orders-status";
import { formatPaise } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Orders" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const paymentBadge = (ps: string) =>
  ps === "PAID" ? "success" : ps === "FAILED" ? "destructive" : ps === "REFUNDED" ? "warning" : "secondary";

export default async function AdminOrdersPage({ searchParams }: { searchParams: SearchParams }) {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : (sp[k] as string | undefined)) ?? "";
  const q = one("q").trim().toLowerCase();
  const status = one("status") || "all";
  const payment = one("payment") || "all";
  const page = Math.max(1, Number(one("page")) || 1);
  const pageSize = 20;

  // Latest orders first; search/filter/paginate in memory (store scale is
  // hundreds-to-low-thousands of orders — same approach as catalogue
  // faceting, keeps filters shareable and total counts exact).
  const allOrders = (await listRows(T.orders, [Query.orderDesc("$createdAt")])).map(mapOrder);
  const filtered = allOrders.filter((order) => {
    if (q !== "" && !order.orderNumber.toLowerCase().includes(q) && !order.email.toLowerCase().includes(q) && !order.phone.includes(q)) {
      return false;
    }
    if (status !== "all" && order.status !== status) return false;
    if (payment !== "all" && order.paymentStatus !== payment) return false;
    return true;
  });
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const orders = filtered.slice((page - 1) * pageSize, page * pageSize);

  // Item counts for the current page only.
  const itemRows = orders.length
    ? await listRows(T.orderItems, [Query.equal("orderId", orders.map((o) => o.id))])
    : [];
  const itemCountByOrder = new Map<string, number>();
  for (const row of itemRows.map(mapOrderItem)) {
    itemCountByOrder.set(row.orderId, (itemCountByOrder.get(row.orderId) ?? 0) + 1);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Orders</h1>
        <p className="text-sm text-muted-foreground">{total} orders</p>
      </div>

      <form className="flex flex-wrap items-center gap-2" action="/admin/orders">
        <Input type="search" name="q" defaultValue={q} placeholder="Order number, email or phone…" className="w-full sm:w-64" aria-label="Search orders" />
        <Select name="status" defaultValue={status}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Filter by status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => (
              <SelectItem key={value} value={value}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select name="payment" defaultValue={payment}>
          <SelectTrigger className="w-full sm:w-40" aria-label="Filter by payment">
            <SelectValue placeholder="Payment" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All payments</SelectItem>
            <SelectItem value="PENDING">Pending</SelectItem>
            <SelectItem value="PAID">Paid</SelectItem>
            <SelectItem value="FAILED">Failed</SelectItem>
            <SelectItem value="REFUNDED">Refunded</SelectItem>
          </SelectContent>
        </Select>
        <Button type="submit" variant="outline">Filter</Button>
      </form>

      <div className="rounded-card border border-border/60 bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Items</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Payment</TableHead>
              <TableHead>Placed</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {orders.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">No orders match these filters.</TableCell>
              </TableRow>
            )}
            {orders.map((order) => (
              <TableRow key={order.id}>
                <TableCell>
                  <Link href={`/admin/orders/${order.id}`} className="font-medium underline-offset-4 hover:underline">
                    {order.orderNumber}
                  </Link>
                  <span className="block text-xs text-muted-foreground">{order.paymentMethod === "COD" ? "COD" : "Online"}</span>
                </TableCell>
                <TableCell>
                  <span className="block max-w-44 truncate">{order.email}</span>
                  <span className="block text-xs text-muted-foreground">{order.phone}</span>
                </TableCell>
                <TableCell>{itemCountByOrder.get(order.id) ?? 0}</TableCell>
                <TableCell className="text-right font-medium">{formatPaise(order.totalPaise)}</TableCell>
                <TableCell><Badge variant={order.status === "CANCELLED" ? "destructive" : order.status === "DELIVERED" ? "success" : "secondary"}>{ORDER_STATUS_LABELS[order.status]}</Badge></TableCell>
                <TableCell><Badge variant={paymentBadge(order.paymentStatus) as never}>{order.paymentStatus}</Badge></TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {order.createdAt.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <nav aria-label="Orders pagination" className="flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/orders?page=${page - 1}${q ? `&q=${encodeURIComponent(q)}` : ""}`} rel="prev">Previous</Link>
            </Button>
          )}
          <span className="text-muted-foreground">Page {page} of {totalPages}</span>
          {page < totalPages && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/orders?page=${page + 1}${q ? `&q=${encodeURIComponent(q)}` : ""}`} rel="next">Next</Link>
            </Button>
          )}
        </nav>
      )}
    </div>
  );
}
