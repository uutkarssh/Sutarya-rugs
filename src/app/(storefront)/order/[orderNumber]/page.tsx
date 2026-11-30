import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";

import { getOrderByNumber } from "@/lib/orders-data";
import { getSessionUser } from "@/lib/auth/session";
import { ORDER_STATUS_LABELS } from "@/lib/orders-status";
import { formatPaise } from "@/lib/money";
import { UpiPaymentPanel } from "@/components/storefront/upi-payment-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

export const metadata: Metadata = { title: "Order confirmation", robots: { index: false } };

type Params = Promise<{ orderNumber: string }>;

/**
 * Post-checkout confirmation. The order number alone is NOT enough to view
 * an order (spec Section K.7): access requires the recent-orders cookie set
 * by checkout, or ownership by the signed-in account. Everyone else is sent
 * to /track-order, which also requires the email or phone on file.
 */
export default async function OrderConfirmationPage({ params }: { params: Params }) {
  const { orderNumber } = await params;
  if (!/^SR-\d{4}-\d{6}$/.test(orderNumber)) notFound();

  const withRelations = await getOrderByNumber(orderNumber);
  if (!withRelations) notFound();
  const { order, items, payments } = withRelations;

  // Latest open payment session for the live UPI panel.
  const latestOpenPayment = [...payments]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .find((p) => p.famOrderId !== null) ?? null;

  // Access check: cookie (this browser placed the order) or ownership.
  const cookieStore = await cookies();
  const recent = (cookieStore.get("recent_orders")?.value ?? "").split(",").filter(Boolean);
  const user = await getSessionUser();
  const authorized = recent.includes(orderNumber) || (user !== null && order.profileId === user.id);
  if (!authorized) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center sm:px-6">
        <h1 className="font-display text-title font-medium tracking-tight">Verify to view this order</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          For privacy, order details need verification. Please track it with the order number plus
          the email or phone used at checkout.
        </p>
        <Button asChild className="mt-6">
          <Link href={`/track-order?order=${orderNumber}`}>Track this order</Link>
        </Button>
      </div>
    );
  }

  const address = order.shippingAddress;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:py-12">
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta-deep">
          {order.status === "CONFIRMED" || order.status === "PENDING_PAYMENT" ? "Thank you!" : "Order"}
        </p>
        <h1 className="mt-2 font-display text-title font-medium tracking-tight sm:text-display">{orderNumber}</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {order.paymentStatus === "PAID"
            ? "Payment received — your order is confirmed."
            : order.paymentMethod === "COD"
              ? "Pay the courier when your order arrives."
              : "Payment is pending. Complete it from the panel below — the status updates automatically once the bank confirms your UPI transfer."}
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Badge variant={order.status === "CANCELLED" ? "destructive" : "success"}>
            {ORDER_STATUS_LABELS[order.status]}
          </Badge>
          <Badge variant="secondary">
            {order.paymentMethod === "COD" ? "Cash on Delivery" : "UPI (online)"}
          </Badge>
        </div>
      </div>

      <div className="mt-6">
        {order.paymentMethod === "UPI" &&
          order.paymentStatus === "PENDING" &&
          order.status === "PENDING_PAYMENT" &&
          latestOpenPayment?.famOrderId && (
            <UpiPaymentPanel
              orderNumber={orderNumber}
              famOrderId={latestOpenPayment.famOrderId}
              hostedCheckoutUrl={`https://famgateway.in/pay.php?order_id=${encodeURIComponent(latestOpenPayment.famOrderId)}`}
            />
          )}
      </div>

      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Delivering to</CardTitle></CardHeader>
          <CardContent className="text-sm leading-relaxed text-muted-foreground">
            <p className="font-medium text-foreground">{address.name}</p>
            <p>{address.line1}{address.line2 ? `, ${address.line2}` : ""}</p>
            <p>{address.city}, {address.state} {address.pincode}</p>
            <p>{address.country}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Summary</CardTitle></CardHeader>
          <CardContent>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{formatPaise(order.subtotalPaise)}</dd></div>
              {order.discountPaise > 0 && (
                <div className="flex justify-between text-emerald-700"><dt>Discount {order.couponCode ? `(${order.couponCode})` : ""}</dt><dd>−{formatPaise(order.discountPaise)}</dd></div>
              )}
              <div className="flex justify-between"><dt className="text-muted-foreground">Shipping</dt><dd>{order.shippingPaise === 0 ? "Free" : formatPaise(order.shippingPaise)}</dd></div>
              <Separator />
              <div className="flex justify-between text-base font-semibold"><dt>Total</dt><dd>{formatPaise(order.totalPaise)}</dd></div>
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader><CardTitle>Items</CardTitle></CardHeader>
        <CardContent>
          <ul className="space-y-3 text-sm">
            {items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="font-medium">{item.productName}</span>
                  <span className="text-muted-foreground"> · {item.variantLabel} × {item.quantity}</span>
                </span>
                <span className="font-semibold">{formatPaise(item.unitPricePaise * item.quantity)}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <p className="mt-8 text-center text-sm text-muted-foreground">
        A confirmation email is on its way{order.email ? ` to ${order.email}` : ""}. You can check the status any time on the{" "}
        <Link href={`/track-order?order=${orderNumber}`} className="font-medium text-foreground underline-offset-4 hover:underline">
          order tracking page
        </Link>
        .
      </p>
    </div>
  );
}
