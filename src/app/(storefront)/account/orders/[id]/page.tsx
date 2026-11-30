import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { ORDER_STATUS_LABELS } from "@/lib/orders-status";
import { formatPaise } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = { title: "Order details", robots: { index: false } };

type Params = Promise<{ id: string }>;

export default async function AccountOrderDetailPage({ params }: { params: Params }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) return null;

  // OWNERSHIP: only the buyer's own orders are visible (spec Section L).
  const order = await db.order.findFirst({
    where: { id, profileId: user.id },
    include: { items: true, events: { orderBy: { createdAt: "asc" } } },
  });
  if (!order) notFound();

  const address = order.shippingAddress as { name: string; line1: string; line2: string | null; city: string; state: string; pincode: string; country: string };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold">{order.orderNumber}</h2>
          <p className="text-xs text-muted-foreground">
            {new Date(order.createdAt).toLocaleString("en-IN")} · {order.paymentMethod === "COD" ? "Cash on Delivery" : "Online payment"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={order.status === "CANCELLED" ? "destructive" : order.status === "DELIVERED" ? "success" : "secondary"}>
            {ORDER_STATUS_LABELS[order.status]}
          </Badge>
          <Badge variant={order.paymentStatus === "PAID" ? "success" : "secondary"}>{order.paymentStatus}</Badge>
        </div>
      </div>

      <Card>
        <CardContent className="space-y-4 p-6">
          <ul className="space-y-3 text-sm">
            {order.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-3">
                <span>
                  <span className="font-medium">{item.productName}</span>
                  <span className="text-muted-foreground"> · {item.variantLabel} × {item.quantity}</span>
                </span>
                <span className="font-semibold">{formatPaise(item.unitPricePaise * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="h-px bg-border" />
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{formatPaise(order.subtotalPaise)}</dd></div>
            {order.discountPaise > 0 && <div className="flex justify-between text-emerald-700"><dt>Discount</dt><dd>−{formatPaise(order.discountPaise)}</dd></div>}
            <div className="flex justify-between"><dt className="text-muted-foreground">Shipping</dt><dd>{order.shippingPaise === 0 ? "Free" : formatPaise(order.shippingPaise)}</dd></div>
            <div className="flex justify-between text-base font-semibold"><dt>Total</dt><dd>{formatPaise(order.totalPaise)}</dd></div>
          </dl>
        </CardContent>
      </Card>

      <div className="grid gap-6 sm:grid-cols-2">
        <Card>
          <CardContent className="p-6 text-sm">
            <h3 className="font-semibold">Delivering to</h3>
            <p className="mt-2 text-muted-foreground">
              {address.name}<br />
              {address.line1}{address.line2 ? `, ${address.line2}` : ""}<br />
              {address.city}, {address.state} {address.pincode}<br />
              {address.country}
            </p>
            {order.courierName && (
              <p className="mt-3"><span className="text-muted-foreground">Courier: </span>{order.courierName}
                {order.trackingNumber && <span className="text-muted-foreground"> · </span>}
                {order.trackingNumber && <span className="font-medium">{order.trackingNumber}</span>}
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <h3 className="text-sm font-semibold">History</h3>
            <ul className="mt-3 space-y-2 text-sm">
              {order.events.map((event) => (
                <li key={event.id} className="flex gap-3">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-terracotta" aria-hidden="true" />
                  <div>
                    <p className="font-medium">{ORDER_STATUS_LABELS[event.status]}</p>
                    <p className="text-xs text-muted-foreground">{new Date(event.createdAt).toLocaleString("en-IN")}</p>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Button asChild variant="outline">
        <Link href={`/track-order?order=${order.orderNumber}`}>Track this order</Link>
      </Button>
    </div>
  );
}
