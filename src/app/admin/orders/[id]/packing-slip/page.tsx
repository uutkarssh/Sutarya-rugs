import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getOrderById } from "@/lib/orders-data";
import { getStoreSettings } from "@/lib/settings";
import { formatPaise } from "@/lib/money";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Packing slip", robots: { index: false } };

type Params = Promise<{ id: string }>;

/** Printable packing slip — warehouse copy, no prices. */
export default async function PackingSlipPage({ params }: { params: Params }) {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const { id } = await params;
  const [withRelations, settings] = await Promise.all([getOrderById(id), getStoreSettings()]);
  if (!withRelations) notFound();
  const { order, items } = withRelations;

  const address = order.shippingAddress;

  return (
    <div className="mx-auto max-w-2xl bg-card p-8 text-sm print:p-0">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-xl font-semibold">{settings.store.name}</h1>
          <p className="text-muted-foreground">PACKING SLIP</p>
        </div>
        <div className="text-right">
          <p className="font-semibold">{order.orderNumber}</p>
          <p className="text-muted-foreground">{new Date(order.createdAt).toLocaleDateString("en-IN")}</p>
          <p className="text-muted-foreground">{order.paymentMethod === "COD" ? "CASH ON DELIVERY" : "Prepaid"}</p>
        </div>
      </div>

      {order.paymentMethod === "COD" && order.paymentStatus === "PARTIALLY_PAID" && (
        <p className="mt-4 rounded-xl border-2 border-amber-500 bg-amber-50 p-4 text-center text-base font-bold tracking-wide text-amber-900 print:border-2">
          COLLECT {formatPaise(order.balanceDuePaise ?? 0)} ON DELIVERY (advance {formatPaise(order.advancePaise ?? 0)} already paid)
        </p>
      )}
      {order.paymentMethod === "COD" && order.paymentStatus === "PENDING" && (
        <p className="mt-4 rounded-xl border-2 border-amber-500 bg-amber-50 p-4 text-center text-base font-bold tracking-wide text-amber-900">
          COLLECT {formatPaise(order.totalPaise)} ON DELIVERY (legacy COD — nothing paid online)
        </p>
      )}

      <div className="mt-6 rounded-xl border-2 border-dashed border-border p-4">
        <h3 className="font-semibold">Ship to</h3>
        <p className="text-muted-foreground">
          {address.name} · {address.phone}<br />
          {address.line1}{address.line2 ? `, ${address.line2}` : ""}<br />
          {address.city}, {address.state} {address.pincode}<br />
          {address.country}
        </p>
      </div>

      <table className="mt-6 w-full">
        <thead>
          <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
            <th className="py-2">Item</th>
            <th className="py-2">Variant</th>
            <th className="py-2 text-center">Qty</th>
            <th className="py-2">Packed ✓</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} className="border-b border-border/60">
              <td className="py-3">{item.productName}</td>
              <td className="py-3 text-muted-foreground">{item.variantLabel}</td>
              <td className="py-3 text-center">{item.quantity}</td>
              <td className="py-3"><span className="inline-block size-5 rounded border-2 border-border" aria-hidden="true" /></td>
            </tr>
          ))}
        </tbody>
      </table>

      {order.notes && (
        <p className="mt-4 text-xs"><span className="font-semibold">Notes: </span><span className="text-muted-foreground">{order.notes}</span></p>
      )}
      <script dangerouslySetInnerHTML={{ __html: "window.addEventListener('load', () => window.print())" }} />
    </div>
  );
}
