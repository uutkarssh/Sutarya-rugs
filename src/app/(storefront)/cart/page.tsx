"use client";

import Image from "next/image";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useCart } from "@/hooks/use-cart";
import { cartSubtotalPaise } from "@/lib/cart-store";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { formatPaise } from "@/lib/money";

/**
 * Cart page. Guest lines come from localStorage; logged-in users get the
 * same cart merged server-side at checkout (Phase 5). Totals shown here are
 * client-side display values — the server recomputes at checkout.
 */
export default function CartPage() {
  const { lines, hydrated, setQuantity, remove } = useCart();
  const subtotal = cartSubtotalPaise(lines);
  const freeShippingGap = DEFAULT_SETTINGS.freeShippingThresholdPaise - subtotal;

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
          <ul className="space-y-4">
            {lines.map((line) => (
              <li
                key={line.variantSku}
                className="flex gap-4 rounded-card border border-border/60 bg-card p-4"
              >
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
                        onClick={() => setQuantity(line.variantSku, line.quantity - 1)}
                        aria-label="Decrease quantity"
                        className="flex size-10 items-center justify-center rounded-l-lg transition-colors hover:bg-secondary/60 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                      >
                        <Minus className="size-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-8 text-center text-sm font-semibold tabular-nums">{line.quantity}</span>
                      <button
                        type="button"
                        onClick={() => setQuantity(line.variantSku, line.quantity + 1)}
                        aria-label="Increase quantity"
                        className="flex size-10 items-center justify-center rounded-r-lg transition-colors hover:bg-secondary/60 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="text-sm font-semibold">{formatPaise(line.pricePaise * line.quantity)}</p>
                    <button
                      type="button"
                      onClick={() => remove(line.variantSku)}
                      aria-label={`Remove ${line.productName} from bag`}
                      className="flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-red-50 hover:text-destructive outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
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
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="font-semibold">{formatPaise(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Shipping</dt>
                <dd className="text-muted-foreground">Calculated at checkout</dd>
              </div>
            </dl>
            <Separator className="my-4" />
            {freeShippingGap > 0 ? (
              <p className="text-xs text-muted-foreground">
                Add {formatPaise(freeShippingGap)} more for free shipping.
              </p>
            ) : (
              <p className="text-xs font-medium text-emerald-700">Free shipping unlocked.</p>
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
