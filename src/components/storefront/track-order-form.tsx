"use client";

import * as React from "react";
import { Loader2, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ORDER_STATUS_LABELS, TRACKING_TIMELINE, type OrderStatus } from "@/lib/orders-status";
import { cn } from "@/lib/utils";

type TrackedOrder = {
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: "RAZORPAY" | "COD";
  placedAt: string;
  courierName: string | null;
  trackingNumber: string | null;
  items: { productName: string; variantLabel: string; quantity: number }[];
  timeline: { status: string; note: string | null; at: string }[];
};

/** Order tracking form (order number + email/phone), public. */
export function TrackOrderForm({ initialOrderNumber }: { initialOrderNumber?: string }) {
  const [orderNumber, setOrderNumber] = React.useState(initialOrderNumber ?? "");
  const [contact, setContact] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [order, setOrder] = React.useState<TrackedOrder | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOrder(null);
    try {
      const res = await fetch("/api/track-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber: orderNumber.trim().toUpperCase(), contact: contact.trim() }),
      });
      const json: { ok?: boolean; order?: TrackedOrder; error?: string } = await res.json().catch(() => ({}));
      if (res.ok && json.ok && json.order) {
        setOrder(json.order);
      } else {
        setError(json.error ?? "Could not find that order.");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} className="space-y-4 rounded-card border border-border/60 bg-card p-6" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="track-order">Order number</Label>
            <Input
              id="track-order"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
              placeholder="SR-2026-000123"
              maxLength={14}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="track-contact">Email or phone used at checkout</Label>
            <Input
              id="track-contact"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>
        </div>
        {error && <p className="text-sm font-medium text-destructive">{error}</p>}
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Search className="size-4" aria-hidden="true" />}
          Track order
        </Button>
      </form>

      {order && (
        <Card>
          <CardContent className="space-y-6 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-display text-lg font-semibold">{order.orderNumber}</p>
                <p className="text-xs text-muted-foreground">
                  Placed {new Date(order.placedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })} ·{" "}
                  {order.paymentMethod === "COD" ? "Cash on Delivery" : "Online payment"}
                </p>
              </div>
              <p className="text-sm font-medium">{ORDER_STATUS_LABELS[order.status as OrderStatus] ?? order.status}</p>
            </div>

            {/* Progress timeline */}
            <ol className="flex items-center" aria-label="Order progress">
              {TRACKING_TIMELINE.map((stage, i) => {
                const reached = order.timeline.some((e) => e.status === stage);
                const isCurrent = order.status === stage;
                return (
                  <li key={stage} className={cn("flex items-center", i < TRACKING_TIMELINE.length - 1 && "flex-1")}>
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold",
                        reached ? "border-terracotta bg-terracotta text-terracotta-foreground" : "border-border text-muted-foreground",
                      )}
                      aria-hidden="true"
                    >
                      {i + 1}
                    </span>
                    <span className={cn("ml-2 hidden text-xs sm:block", isCurrent ? "font-semibold" : "text-muted-foreground")}>
                      {ORDER_STATUS_LABELS[stage]}
                    </span>
                    {i < TRACKING_TIMELINE.length - 1 && (
                      <span className={cn("mx-2 h-0.5 flex-1", reached ? "bg-terracotta" : "bg-border")} aria-hidden="true" />
                    )}
                  </li>
                );
              })}
            </ol>

            {order.courierName && (
              <p className="text-sm">
                <span className="text-muted-foreground">Courier: </span>
                {order.courierName}
                {order.trackingNumber && (
                  <>
                    <span className="text-muted-foreground"> · Tracking: </span>
                    <span className="font-medium">{order.trackingNumber}</span>
                  </>
                )}
              </p>
            )}

            <div>
              <h2 className="text-sm font-semibold">Items</h2>
              <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                {order.items.map((item, i) => (
                  <li key={i}>
                    {item.productName} · {item.variantLabel} × {item.quantity}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="text-sm font-semibold">History</h2>
              <ul className="mt-2 space-y-2 text-sm">
                {order.timeline.map((event, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-terracotta" aria-hidden="true" />
                    <div>
                      <p className="font-medium">{ORDER_STATUS_LABELS[event.status as OrderStatus] ?? event.status}</p>
                      {event.note && <p className="text-muted-foreground">{event.note}</p>}
                      <p className="text-xs text-muted-foreground">{new Date(event.at).toLocaleString("en-IN")}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
