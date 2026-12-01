import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getOrderById } from "@/lib/orders-data";
import { getStoreSettings } from "@/lib/settings";
import { formatPaise } from "@/lib/money";
import { siteUrl } from "@/lib/site";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Invoice", robots: { index: false } };

type Params = Promise<{ id: string }>;

/** Printable GST invoice (browser print dialog; no PDF library needed). */
export default async function InvoicePage({ params }: { params: Params }) {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const { id } = await params;
  const [withRelations, settings] = await Promise.all([getOrderById(id), getStoreSettings()]);
  if (!withRelations) notFound();
  const { order, items, payments } = withRelations;

  const address = order.shippingAddress;
  return (
    <div className="mx-auto max-w-2xl bg-card p-8 text-sm print:p-0">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-xl font-semibold">{settings.store.name}</h1>
          <p className="text-muted-foreground">{settings.store.address}</p>
          <p className="text-muted-foreground">{settings.store.email} · {settings.store.phone}</p>
        </div>
        <div className="text-right">
          <h2 className="font-display text-lg font-semibold">TAX INVOICE</h2>
          <p className="text-muted-foreground">{order.orderNumber}</p>
          <p className="text-muted-foreground">{new Date(order.createdAt).toLocaleDateString("en-IN")}</p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-6">
        <div>
          <h3 className="font-semibold">Billed & shipped to</h3>
          <p className="text-muted-foreground">
            {address.name}<br />
            {address.line1}{address.line2 ? `, ${address.line2}` : ""}<br />
            {address.city}, {address.state} {address.pincode}<br />
            {address.country}
          </p>
          <p className="mt-1 text-muted-foreground">{order.email} · {order.phone}</p>
        </div>
        <div>
          <h3 className="font-semibold">Payment</h3>
          <p className="text-muted-foreground">
            {order.paymentMethod === "COD" ? "Cash on Delivery (advance online)" : "UPI (online payment)"}<br />
            Status: {order.paymentStatus}
            {payments[0]?.utr ? ` · UTR ${payments[0].utr}` : ""}
          </p>
          {order.paymentStatus === "PARTIALLY_PAID" && (
            <p className="mt-1 text-muted-foreground">
              Advance received: {formatPaise(order.advancePaise ?? 0)}<br />
              Balance on delivery: {formatPaise(order.balanceDuePaise ?? 0)}
            </p>
          )}
        </div>
      </div>

      <table className="mt-6 w-full">
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
            <th className="py-2">Item</th>
            <th className="py-2 text-center">Qty</th>
            <th className="py-2 text-right">Unit</th>
            <th className="py-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} className="border-b border-border/60">
              <td className="py-2">
                {item.productName}
                <span className="block text-xs text-muted-foreground">{item.variantLabel}</span>
              </td>
              <td className="py-2 text-center">{item.quantity}</td>
              <td className="py-2 text-right">{formatPaise(item.unitPricePaise)}</td>
              <td className="py-2 text-right">{formatPaise(item.unitPricePaise * item.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="mt-4 ml-auto max-w-56 space-y-1 text-right">
        <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{formatPaise(order.subtotalPaise)}</dd></div>
        {order.discountPaise > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">Discount</dt><dd>−{formatPaise(order.discountPaise)}</dd></div>}
        <div className="flex justify-between"><dt className="text-muted-foreground">Shipping</dt><dd>{formatPaise(order.shippingPaise)}</dd></div>
        <div className="flex justify-between border-t border-border pt-1 text-base font-semibold"><dt>Total</dt><dd>{formatPaise(order.totalPaise)}</dd></div>
        {order.paymentStatus === "PARTIALLY_PAID" && (
          <>
            <div className="flex justify-between"><dt className="text-muted-foreground">Advance received</dt><dd>{formatPaise(order.advancePaise ?? 0)}</dd></div>
            <div className="flex justify-between font-semibold"><dt>Balance — COLLECT ON DELIVERY</dt><dd>{formatPaise(order.balanceDuePaise ?? 0)}</dd></div>
          </>
        )}
      </dl>

      <p className="mt-8 text-xs text-muted-foreground">
        Prices include applicable taxes. Thank you for buying handwoven — {siteUrl}
      </p>
      <script dangerouslySetInnerHTML={{ __html: "window.addEventListener('load', () => window.print())" }} />
    </div>
  );
}
