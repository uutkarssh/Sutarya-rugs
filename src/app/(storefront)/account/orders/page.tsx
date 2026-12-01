import type { Metadata } from "next";
import Link from "next/link";

import { getOrdersForProfile } from "@/lib/orders-data";
import { getSessionUser } from "@/lib/auth/session";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/orders-status";
import { formatPaise } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = { title: "Your orders", robots: { index: false } };

/**
 * Customer order list (Fix request 2 §2): real orders AND the customer's own
 * pending / failed payment attempts — each pending attempt carries a direct
 * "Complete payment" (retry) link to its order page.
 */
export default async function AccountOrdersPage() {
  const user = await getSessionUser();
  if (!user) return null;

  const orders = await getOrdersForProfile(user.id);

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
      {orders.map(({ order, items }) => {
        const needsPayment = order.status === "PENDING_PAYMENT" && order.paymentStatus === "PENDING";
        const failed = order.paymentStatus === "FAILED" || (order.status === "CANCELLED" && order.paymentStatus === "PENDING");
        return (
          <li key={order.id}>
            <Link href={`/account/orders/${order.id}`} className="block rounded-card outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
              <Card className="transition-colors hover:border-ink/25">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
                  <div className="min-w-0">
                    <p className="font-display font-semibold">{order.orderNumber}</p>
                    <p className="text-xs text-muted-foreground">
                      {order.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })} ·{" "}
                      {items.length} item(s) · {order.paymentMethod === "COD" ? "COD (advance online)" : "Online"}
                    </p>
                    {order.paymentStatus === "PARTIALLY_PAID" && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Advance {formatPaise(order.advancePaise ?? 0)} paid · {formatPaise(order.balanceDuePaise ?? 0)} on delivery
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    {needsPayment && (
                      <Badge variant="warning" className="font-medium">
                        Payment pending — tap to complete
                      </Badge>
                    )}
                    {failed && <Badge variant="destructive">Payment not completed</Badge>}
                    {!needsPayment && !failed && (
                      <Badge variant={order.status === "CANCELLED" ? "destructive" : order.status === "DELIVERED" ? "success" : "secondary"}>
                        {ORDER_STATUS_LABELS[order.status]}
                      </Badge>
                    )}
                    {order.paymentStatus === "PARTIALLY_PAID" && <Badge variant="secondary">{PAYMENT_STATUS_LABELS[order.paymentStatus]}</Badge>}
                    <p className="font-semibold">{formatPaise(order.totalPaise)}</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
