"use client";

import { Plus } from "lucide-react";
import { toast } from "sonner";

import { useCart } from "@/hooks/use-cart";
import type { CartLine } from "@/lib/cart-store";
import { cn } from "@/lib/utils";

/**
 * Round black add button on product cards (spec Section E). Adds the default
 * variant to the guest cart; disabled and dimmed when out of stock.
 * Extra `className` is MERGED with the defaults (never replaces them).
 */
export function AddToCartButton({
  line,
  disabled,
  disabledReason,
  className,
}: {
  line: Omit<CartLine, "quantity">;
  disabled: boolean;
  disabledReason?: string;
  className?: string;
}) {
  const { add } = useCart();

  return (
    <button
      type="button"
      aria-label={disabled ? (disabledReason ?? "Out of stock") : `Add ${line.productName} to cart`}
      disabled={disabled}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        add(line, 1);
        toast.success("Added to bag", { description: `${line.productName} · ${line.variantLabel}` });
      }}
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-all hover:scale-105 disabled:pointer-events-none disabled:opacity-30 outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
        className,
      )}
    >
      <Plus className="size-4" aria-hidden="true" />
    </button>
  );
}
