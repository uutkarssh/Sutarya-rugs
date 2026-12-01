"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { DeliverToPincode } from "@/components/storefront/deliver-to-pincode";
import { useCart } from "@/hooks/use-cart";
import { cartSubtotalPaise } from "@/lib/cart-store";
import { formatPaise } from "@/lib/money";
import { useRememberedPincode } from "@/lib/delivery-pincode";

type Estimate = {
  pincode: string;
  couponCode: string;
  linesKey: string;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  totalPaise: number;
  freeThresholdPaise: number;
  couponApplied: boolean;
  couponError: string | null;
  stockIssue: string | null;
  unavailable: boolean;
};

/**
 * Cart page (spec Section I): line items with stock-limited steppers, remove,
 * coupon field, shipping estimate by pincode, order summary. Totals come
 * from /api/cart/estimate — the server recomputes every rupee (Section K.1).
 */
export default function CartPage() {
  const { lines, hydrated, setQuantity, remove } = useCart();
  const localSubtotal = cartSubtotalPaise(lines);
  // Remembered delivery pincode (asked once — Fix request 2 §4). Reactive:
  // changing it on any page updates every estimate.
  const rememberedPincode = useRememberedPincode();
  const pincode = rememberedPincode ?? "";
  const [couponCode, setCouponCode] = React.useState("");
  const [estimate, setEstimate] = React.useState<Estimate | null>(null);
  const [estimating, setEstimating] = React.useState(false);

  const pincodeValid = /^[1-9]\d{5}$/.test(pincode);

  // Every cart change gets a toast (spec fix: feedback on all item changes).
  const changeQuantity = (line: (typeof lines)[number], quantity: number) => {
    if (quantity <= 0) return removeLine(line);
    setQuantity(line.variantSku, quantity);
    toast.success(`${line.productName} · ${quantity} in bag`, {
      description: line.variantLabel,
    });
  };

  const removeLine = (line: (typeof lines)[number]) => {
    remove(line.variantSku);
    toast("Removed from bag", { description: `${line.productName} · ${line.variantLabel}` });
  };
  const linesKey = lines.map((l) => `${l.variantSku}:${l.quantity}`).join("|");
  // The estimate is only displayed when it matches the CURRENT inputs —
  // stale results (old pincode/coupon/lines) are ignored at render time.
  const freshEstimate =
    estimate && estimate.pincode === pincode && estimate.couponCode === couponCode && estimate.linesKey === linesKey
      ? estimate
      : null;

  // Server-side estimate whenever lines / pincode / coupon change (spec K.1 —
  // the client displays; the server computes).
  React.useEffect(() => {
    if (!hydrated || lines.length === 0 || !/^[1-9]\d{5}$/.test(pincode)) return;

    const currentKey = lines.map((l) => `${l.variantSku}:${l.quantity}`).join("|");
    const timer = setTimeout(async () => {
      setEstimating(true);
      try {
        const res = await fetch("/api/cart/estimate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lines: lines.map((l) => ({ sku: l.variantSku, quantity: l.quantity })),
            pincode,
            couponCode: couponCode || undefined,
          }),
        });
        const json: Omit<Estimate, "pincode" | "couponCode" | "linesKey"> & { error?: string } = await res.json().catch(() => ({}));
        if (res.ok) {
          setEstimate({ ...json, pincode, couponCode, linesKey: currentKey });
        }
      } finally {
        setEstimating(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [hydrated, lines, pincode, couponCode]);

  const freeGap = freshEstimate ? freshEstimate.freeThresholdPaise - freshEstimate.subtotalPaise : 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      <h1 className="font-display text-title font-medium tracking-tight sm:text-display">Your bag</h1>

      {!hydrated ? (
        <div className="mt-8 space-y-4" aria-busy="true" aria-label="Loading cart">
          {[0, 1].map((i) => (
            <div key={i} className="flex gap-4 rounded-card border border-border/60 bg-card p-4">
              <Skeleton className="size-24 rounded-lg" />
              <div className="flex-1 space-y-2 py-1">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
                <Skeleton className="h-3 w-1/4" />
              </div>
            </div>
          ))}
        </div>
      ) : lines.length === 0 ? (
        <div className="mt-8 rounded-card border border-dashed border-sand-deep bg-card p-12 text-center">
          <ShoppingBag className="mx-auto size-10 text-muted-foreground/50" aria-hidden="true" />
          <p className="mt-4 font-display text-lg font-semibold">Your bag is empty</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Handwoven rugs, kilims and crafts are waiting.
          </p>
          <Button asChild className="mt-6">
            <Link href="/collections">Browse collections</Link>
          </Button>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
          <ul className="min-w-0 space-y-4">
            {lines.map((line) => (
              <li key={line.variantSku} className="flex gap-4 rounded-card border border-border/60 bg-card p-4">
                <Link
                  href={`/products/${line.productSlug}`}
                  className="image-panel relative size-24 shrink-0 overflow-hidden rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  {line.imageUrl && (
                    <Image src={line.imageUrl} alt={line.productName} fill sizes="96px" className="object-cover" />
                  )}
                </Link>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <Link
                    href={`/products/${line.productSlug}`}
                    className="truncate font-display text-sm font-semibold hover:underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                  >
                    {line.productName}
                  </Link>
                  <p className="text-xs text-muted-foreground">{line.variantLabel}</p>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="flex h-10 items-center rounded-lg border border-border" role="group" aria-label={`Quantity for ${line.productName}`}>
                      <button
                        type="button"
                        onClick={() => changeQuantity(line, line.quantity - 1)}
                        aria-label="Decrease quantity"
                        className="flex size-11 items-center justify-center rounded-l-lg transition-colors hover:bg-secondary/60 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                      >
                        <Minus className="size-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-8 text-center text-sm font-semibold tabular-nums">{line.quantity}</span>
                      <button
                        type="button"
                        onClick={() => changeQuantity(line, line.quantity + 1)}
                        aria-label="Increase quantity"
                        className="flex size-11 items-center justify-center rounded-r-lg transition-colors hover:bg-secondary/60 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="text-sm font-semibold">{formatPaise(line.pricePaise * line.quantity)}</p>
                    <button
                      type="button"
                      onClick={() => removeLine(line)}
                      aria-label={`Remove ${line.productName} from bag`}
                      className="flex size-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-red-50 hover:text-destructive outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <aside aria-label="Order summary" className="h-fit rounded-card border border-border/60 bg-card p-5 lg:sticky lg:top-28">
            <h2 className="font-display text-lg font-semibold">Summary</h2>

            <div className="mt-4 space-y-3">
              <div className="space-y-1.5">
                <DeliverToPincode />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Remembered for the product pages and checkout — you only enter it once.
                </p>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="cart-coupon" className="text-sm font-medium">
                  Coupon code
                </label>
                <Input
                  id="cart-coupon"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase().trim())}
                  placeholder="e.g. WELCOME10"
                  className="h-10"
                />
                {estimate?.couponError && (
                  <p className="text-xs font-medium text-destructive">{freshEstimate?.couponError}</p>
                )}
                {freshEstimate?.couponApplied && (
                  <p className="text-xs font-medium text-emerald-700">
                    Coupon applied — you save {formatPaise(freshEstimate.discountPaise)}
                  </p>
                )}
              </div>
            </div>

            <Separator className="my-4" />

            {freshEstimate ? (
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd className="font-semibold">{formatPaise(freshEstimate.subtotalPaise)}</dd>
                </div>
                {freshEstimate?.discountPaise > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <dt>Discount</dt>
                    <dd>−{formatPaise(freshEstimate?.discountPaise)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Shipping</dt>
                  <dd>{freshEstimate.shippingPaise === 0 ? "Free" : formatPaise(freshEstimate.shippingPaise)}</dd>
                </div>
                <Separator />
                <div className="flex justify-between text-base font-semibold">
                  <dt>Total</dt>
                  <dd>{formatPaise(freshEstimate.totalPaise)}</dd>
                </div>
              </dl>
            ) : (
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd className="font-semibold">{formatPaise(localSubtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Shipping</dt>
                  <dd className="text-muted-foreground">{pincodeValid ? (estimating ? "Calculating…" : "—") : "Enter pincode"}</dd>
                </div>
              </dl>
            )}

            {estimate && freeGap > 0 && (
              <p className="mt-3 text-xs text-muted-foreground">
                Add {formatPaise(freeGap)} more for free shipping.
              </p>
            )}
            {estimate && freeGap <= 0 && (
              <p className="mt-3 text-xs font-medium text-emerald-700">Free shipping unlocked.</p>
            )}
            {estimate?.stockIssue && (
              <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs font-medium text-amber-800">{freshEstimate?.stockIssue}</p>
            )}
            {estimate?.unavailable && (
              <p className="mt-3 rounded-lg bg-red-50 p-2 text-xs font-medium text-red-800">
                An item in your bag is no longer available — it will be removed at checkout.
              </p>
            )}

            <Button asChild size="lg" className="mt-4 w-full">
              <Link href="/checkout">Proceed to checkout</Link>
            </Button>
            <Link
              href="/collections"
              className="mt-3 block text-center text-sm text-muted-foreground underline-offset-4 hover:underline"
            >
              Continue shopping
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
