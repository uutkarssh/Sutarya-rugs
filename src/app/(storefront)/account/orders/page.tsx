import type { Metadata } from "next";
import Link from "next/link";

import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { ORDER_STATUS_LABELS } from "@/lib/orders-status";
import { formatPaise } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = { title: "Your orders", robots: { index: false } };

export default async function AccountOrdersPage() {
  const user = await getSessionUser();
  if (!user) return null;

  const orders = await db.order.findMany({
    where: { profileId: user.id },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { items: true } } },
  });

  if (orders.length === 0) {
    return (
      <p className="rounded-card border border-dashed border-sand-deep bg-card p-12 text-center text-sm text-muted-foreground">
        No orders yet — your first rug is waiting.{" "}
        <Link href="/collections" className="font-medium text-terracotta underline-offset-4 hover:underline">Browse collections</Link>
      </p>
    );
  }

  return (
    <ul className="space-y-4">
      {orders.map((order) => (
        <li key={order.id}>
          <Link href={`/account/orders/${order.id}`} className="block rounded-card outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
            <Card className="transition-colors hover:border-ink/25">
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
                <div>
                  <p className="font-display font-semibold">{order.orderNumber}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(order.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })} ·{" "}
                    {order._count.items} item(s) · {order.paymentMethod === "COD" ? "COD" : "Online"}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant={order.status === "CANCELLED" ? "destructive" : order.status === "DELIVERED" ? "success" : "secondary"}>
                    {ORDER_STATUS_LABELS[order.status]}
                  </Badge>
                  <p className="font-semibold">{formatPaise(order.totalPaise)}</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}
