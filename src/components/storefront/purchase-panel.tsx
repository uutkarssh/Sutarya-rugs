"use client";

import * as React from "react";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useCart } from "@/hooks/use-cart";
import { formatPaise } from "@/lib/money";
import { useRememberedPincode } from "@/lib/delivery-pincode";
import { DeliverToPincode } from "@/components/storefront/deliver-to-pincode";
import { cn } from "@/lib/utils";

export type PurchaseVariant = {
  sku: string;
  label: string;
  pricePaise: number;
  compareAtPaise: number | null;
  stock: number;
};

/**
 * Purchase panel (spec Section E): size pills for rug variants, quantity
 * stepper with stock limits, Add to cart. Prices are display-only — the
 * server recomputes everything at checkout (spec Section K.1).
 */
export function PurchasePanel({
  productSlug,
  productName,
  imageUrl,
  variants,
}: {
  productSlug: string;
  productName: string;
  imageUrl: string;
  variants: PurchaseVariant[];
}) {
  const { add } = useCart();
  const [selectedSku, setSelectedSku] = React.useState(variants[0]?.sku ?? "");
  const selected = variants.find((v) => v.sku === selectedSku) ?? variants[0];
  const maxQty = Math.max(1, selected?.stock ?? 0);
  const [qty, setQty] = React.useState(1);
  const [qtyForSku, setQtyForSku] = React.useState(selectedSku);

  // Delivery check (Fix request 2 §4): uses the REMEMBERED pincode — the
  // customer is never asked twice. Shows the server-computed shipping for
  // this product to that pincode.
  const deliveryPincode = useRememberedPincode();
  const [shippingInfo, setShippingInfo] = React.useState<{ feePaise: number; free: boolean } | null>(null);

  React.useEffect(() => {
    if (!deliveryPincode || !selected) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/cart/estimate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lines: [{ sku: selected.sku, quantity: qty }], pincode: deliveryPincode }),
        });
        const json: { shippingPaise?: number } = await res.json().catch(() => ({}));
        if (!cancelled && res.ok && typeof json.shippingPaise === "number") {
          setShippingInfo({ feePaise: json.shippingPaise, free: json.shippingPaise === 0 });
        }
      } catch {
        /* transient — the cart shows the authoritative numbers */
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [deliveryPincode, selected, qty]);

  // Reset quantity when the selected variant changes (render-time adjust,
  // the pattern React recommends instead of an effect).
  if (qtyForSku !== selectedSku) {
    setQtyForSku(selectedSku);
    setQty(1);
  }

  if (!selected) {
    return <p className="text-sm text-muted-foreground">No purchasable variants.</p>;
  }

  const soldOut = selected.stock <= 0;

  return (
    <div className="space-y-6">
      {variants.length > 1 && (
        <fieldset>
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Size
          </legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Choose size">
            {variants.map((v) => (
              <button
                key={v.sku}
                type="button"
                role="radio"
                aria-checked={v.sku === selectedSku}
                disabled={v.stock <= 0}
                onClick={() => setSelectedSku(v.sku)}
                className={cn(
                  "min-h-11 rounded-full border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                  v.sku === selectedSku
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card hover:border-ink/30",
                  v.stock <= 0 && "cursor-not-allowed opacity-40 line-through",
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <div className="flex items-baseline gap-3">
        <span className="font-display text-2xl font-semibold">{formatPaise(selected.pricePaise)}</span>
        {selected.compareAtPaise !== null && selected.compareAtPaise > selected.pricePaise && (
          <span className="text-sm text-muted-foreground line-through">
            {formatPaise(selected.compareAtPaise)}
          </span>
        )}
        <span
          className={cn(
            "text-xs font-medium",
            selected.stock > 0 ? "text-emerald-700" : "text-destructive",
          )}
        >
          {selected.stock > 0
            ? selected.stock <= 3
              ? `Only ${selected.stock} left`
              : "In stock"
            : "Out of stock"}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-12 items-center rounded-lg border border-border bg-card" role="group" aria-label="Quantity">
          <button
            type="button"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            disabled={qty <= 1}
            aria-label="Decrease quantity"
            className="flex size-12 items-center justify-center rounded-l-lg transition-colors hover:bg-secondary/60 disabled:opacity-40 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <Minus className="size-4" aria-hidden="true" />
          </button>
          <span aria-live="polite" className="w-10 text-center text-sm font-semibold tabular-nums">
            {qty}
          </span>
          <button
            type="button"
            onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
            disabled={qty >= maxQty}
            aria-label="Increase quantity"
            className="flex size-12 items-center justify-center rounded-r-lg transition-colors hover:bg-secondary/60 disabled:opacity-40 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <Plus className="size-4" aria-hidden="true" />
          </button>
        </div>

        <Button
          size="lg"
          className="h-12 flex-1 min-w-44"
          disabled={soldOut}
          onClick={() => {
            add(
              {
                productSlug,
                productName,
                variantSku: selected.sku,
                variantLabel: selected.label,
                imageUrl,
                pricePaise: selected.pricePaise,
              },
              qty,
            );
            toast.success("Added to bag", { description: `${productName} · ${selected.label} × ${qty}` });
          }}
        >
          <ShoppingBag className="size-4" aria-hidden="true" />
          {soldOut ? "Out of stock" : "Add to cart"}
        </Button>
      </div>

      {/* Delivery check with the remembered pincode. */}
      <div className="space-y-1 rounded-xl border border-border/60 bg-secondary/30 p-3 text-sm">
        <DeliverToPincode />
        {deliveryPincode && shippingInfo && (
          <p className="text-xs text-muted-foreground">
            {shippingInfo.free
              ? "Free shipping to this pincode on this piece."
              : `Shipping to this pincode: ${formatPaise(shippingInfo.feePaise)} (free above ₹4,999).`}
          </p>
        )}
        <p className="text-xs text-muted-foreground">Handwoven in Bhadohi · delivered across India.</p>
      </div>
    </div>
  );
}
