import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer } from "lucide-react";

import { getOrderById } from "@/lib/orders-data";
import { getRow, T } from "@/lib/appwrite/tables";
import { mapProfile } from "@/lib/appwrite/models";
import { isAbandonedCheckout, ORDER_STATUS_LABELS } from "@/lib/orders-status";
import { releaseOrderStock } from "@/lib/orders-reservations";
import { formatPaise } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { OrderActions } from "@/components/admin/order-actions";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Order detail" };

type Params = Promise<{ id: string }>;

export default async function AdminOrderDetailPage({ params }: { params: Params }) {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const { id } = await params;
  const withRelations = await getOrderById(id);
  if (!withRelations) notFound();
  const { order, items, events, payments } = {
    order: withRelations.order,
    items: withRelations.items,
    events: withRelations.events,
    payments: [...withRelations.payments].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
  };

  // Lazy expiry for THIS order (if its window passed) so the detail view is
  // always honest about whether stock is still held.
  await releaseOrderStock(order).catch(() => {});

  const abandoned = isAbandonedCheckout(order);

  const profileRow = order.profileId ? await getRow(T.profiles, order.profileId) : null;
  const profile = profileRow ? mapProfile(profileRow) : null;

  const address = order.shippingAddress;

  return (
    <div className="space-y-6">
      {abandoned && (
        <p className="rounded-card border border-amber-300/60 bg-amber-50 p-4 text-sm font-medium leading-relaxed text-amber-900">
          Abandoned checkout — this was never paid, so it is not an order. Read-only: use the contact details below to
          follow up. Its stock reservation was released automatically.
        </p>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">{order.orderNumber}</h1>
          <p className="text-sm text-muted-foreground">
            {new Date(order.createdAt).toLocaleString("en-IN")} · {order.paymentMethod === "COD" ? "Cash on Delivery" : "UPI (online payment)"}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge variant={order.status === "CANCELLED" ? "destructive" : order.status === "DELIVERED" ? "success" : "secondary"}>
              {ORDER_STATUS_LABELS[order.status]}
            </Badge>
            <Badge
              variant={
                order.paymentStatus === "PAID"
                  ? "success"
                  : order.paymentStatus === "PARTIALLY_PAID"
                    ? "warning"
                    : order.paymentStatus === "FAILED" || order.paymentStatus === "REFUNDED"
                      ? "destructive"
                      : "secondary"
              }
            >
              Payment: {order.paymentStatus}
            </Badge>
          </div>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href={`/admin/orders/${order.id}/invoice`} target="_blank" rel="noopener noreferrer">
              <Printer className="size-4" aria-hidden="true" /> Invoice
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/admin/orders/${order.id}/packing-slip`} target="_blank" rel="noopener noreferrer">
              <Printer className="size-4" aria-hidden="true" /> Packing slip
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Items</CardTitle></CardHeader>
            <CardContent>
              <ul className="space-y-3 text-sm">
                {items.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="font-medium">{item.productName}</span>
                      <span className="text-muted-foreground"> · {item.variantLabel} × {item.quantity}</span>
                    </span>
                    <span className="font-semibold">{formatPaise(item.unitPricePaise * item.quantity)}</span>
                  </li>
                ))}
              </ul>
              <Separator className="my-4" />
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{formatPaise(order.subtotalPaise)}</dd></div>
                {order.discountPaise > 0 && (
                  <div className="flex justify-between text-emerald-700"><dt>Discount {order.couponCode ? `(${order.couponCode})` : ""}</dt><dd>−{formatPaise(order.discountPaise)}</dd></div>
                )}
                <div className="flex justify-between"><dt className="text-muted-foreground">Shipping</dt><dd>{order.shippingPaise === 0 ? "Free" : formatPaise(order.shippingPaise)}</dd></div>
                <div className="flex justify-between text-base font-semibold"><dt>Total</dt><dd>{formatPaise(order.totalPaise)}</dd></div>
                {order.paymentStatus === "PARTIALLY_PAID" && (
                  <>
                    <Separator />
                    <div className="flex justify-between text-emerald-700"><dt>Advance received online</dt><dd>{formatPaise(order.advancePaise ?? 0)}</dd></div>
                    <div className="flex justify-between font-semibold text-amber-700"><dt>Balance — collect on delivery</dt><dd>{formatPaise(order.balanceDuePaise ?? 0)}</dd></div>
                  </>
                )}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Timeline</CardTitle></CardHeader>
            <CardContent>
              <ol className="space-y-3 text-sm">
                {events.map((event) => (
                  <li key={event.id} className="flex gap-3">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-terracotta" aria-hidden="true" />
                    <div>
                      <p className="font-medium">{ORDER_STATUS_LABELS[event.status] ?? event.status}</p>
                      {event.note && <p className="text-muted-foreground">{event.note}</p>}
                      <p className="text-xs text-muted-foreground">
                        {event.createdAt.toLocaleString("en-IN")}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          {payments.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Payment records</CardTitle></CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  {payments.map((payment) => (
                    <li key={payment.id} className="flex flex-wrap justify-between gap-2">
                      <span className="text-muted-foreground">
                        {payment.utr ? `UTR ${payment.utr}` : payment.famOrderId ?? "—"} · {payment.status}
                      </span>
                      <span className="font-medium">{formatPaise(payment.amountPaise)}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <OrderActions
            orderId={order.id}
            currentStatus={order.status}
            paymentMethod={order.paymentMethod}
            paymentStatus={order.paymentStatus}
            courierName={order.courierName ?? ""}
            trackingNumber={order.trackingNumber ?? ""}
            notes={order.notes ?? ""}
            advancePaise={order.advancePaise}
            balanceDuePaise={order.balanceDuePaise}
            readOnly={abandoned}
          />

          <Card>
            <CardHeader><CardTitle>Customer</CardTitle></CardHeader>
            <CardContent className="text-sm leading-relaxed">
              {profile ? (
                <Link href={`/admin/customers?q=${encodeURIComponent(profile.email)}`} className="font-medium underline-offset-4 hover:underline">
                  {profile.name ?? profile.email}
                </Link>
              ) : (
                <p className="font-medium">Guest checkout</p>
              )}
              <p className="text-muted-foreground">{order.email}</p>
              <p className="text-muted-foreground">{order.phone}</p>
              <Separator className="my-3" />
              <p className="font-medium">{address.name}</p>
              <p className="text-muted-foreground">
                {address.line1}{address.line2 ? `, ${address.line2}` : ""}<br />
                {address.city}, {address.state} {address.pincode}<br />
                {address.country}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
