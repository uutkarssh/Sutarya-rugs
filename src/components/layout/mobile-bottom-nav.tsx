"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, ShoppingBag, User } from "lucide-react";

import { useCart } from "@/hooks/use-cart";
import { cn } from "@/lib/utils";

/**
 * Floating rounded bottom navigation for mobile (spec Section E):
 * Home, Cart, Search, Account. Hidden on lg+ where the header nav takes over.
 *
 * Speed (Fix request 2 §5): links prefetch (Next Link default), and the
 * ACTIVE TAB updates OPTIMISTICALLY the instant it is tapped — the highlight
 * never waits for the server. The layout itself never remounts between tabs.
 */
export function MobileBottomNav() {
  const pathname = usePathname();
  const { count, hydrated } = useCart();

  // Optimistic pending tab: set on tap, cleared by the render-time adjust
  // below as soon as the URL catches up (React's recommended pattern for
  // adjusting state when a prop/value changes — no effect, no cascade).
  const [pending, setPending] = React.useState<{ href: string; forPath: string } | null>(null);
  if (pending !== null && pending.forPath !== pathname) {
    setPending(null);
  }

  const items = [
    { href: "/", label: "Home", icon: Home },
    { href: "/cart", label: "Cart", icon: ShoppingBag, badge: hydrated ? count : 0 },
    { href: "/search", label: "Search", icon: Search },
    { href: "/account", label: "Account", icon: User },
  ];

  return (
    <nav
      aria-label="Bottom navigation"
      className="fixed inset-x-3 bottom-3 z-40 rounded-card border border-border/60 bg-card/95 shadow-lg backdrop-blur lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="grid grid-cols-4">
        {items.map((item) => {
          const isActivePath = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const active = pending?.href === item.href || (pending === null && isActivePath);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                prefetch
                aria-current={isActivePath ? "page" : undefined}
                onClick={() => setPending({ href: item.href, forPath: pathname })}
                className={cn(
                  "relative flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-card py-2 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                  active ? "text-terracotta-deep" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span className="relative">
                  <item.icon className="size-5" aria-hidden="true" />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-4 rounded-full bg-terracotta px-1 text-center text-[10px] font-semibold leading-4 text-terracotta-foreground">
                      {item.badge > 9 ? "9+" : item.badge}
                    </span>
                  )}
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
