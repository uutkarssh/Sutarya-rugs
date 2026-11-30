"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, ShoppingBag } from "lucide-react";

import { useCart } from "@/hooks/use-cart";
import { AnnouncementBar, NavPill } from "@/components/layout/announcement-bar";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { href: "/", label: "Home", match: (p: string) => p === "/" },
  { href: "/collections", label: "All Collections", match: (p: string) => p.startsWith("/collections") },
  { href: "/collections/handwoven-rugs", label: "Rugs", match: (p: string) => p.startsWith("/collections/handwoven") || p.startsWith("/collections/jute") || p.startsWith("/collections/kilim") || p.startsWith("/collections/playful") },
  { href: "/collections/wooden-crafts", label: "Handicrafts", match: (p: string) => p.startsWith("/collections/wooden") || p.startsWith("/collections/brass") || p.startsWith("/collections/wall-hanging") || p.startsWith("/collections/kitchen-dining") },
  { href: "/custom-order", label: "Custom Order", match: (p: string) => p.startsWith("/custom-order") },
];

/**
 * Site header.
 * Desktop (lg+): wordmark, pill nav, search link, bag pill with count.
 * Mobile/tablet: wordmark, compact search bar linking to /search; navigation
 * lives in the bottom nav (mobile) and a scrollable pill row (tablet).
 */
export function SiteHeader({ announcementText }: { announcementText: string }) {
  const pathname = usePathname();
  const { count, hydrated } = useCart();

  return (
    <header className="sticky top-0 z-40 bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <AnnouncementBar text={announcementText} />

      {/* Mobile / tablet: wordmark + search bar */}
      <div className="flex items-center gap-3 px-4 py-3 lg:hidden">
        <Link href="/" className="shrink-0 font-display text-lg font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring/60 rounded-sm">
          Sutarya<span className="text-terracotta">.</span>
        </Link>
        <Link
          href="/search"
          className="flex h-11 flex-1 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm text-muted-foreground transition-colors hover:border-ink/30 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          aria-label="Search products"
        >
          <Search className="size-4" aria-hidden="true" />
          <span className="truncate">Search rugs, kilims, crafts…</span>
        </Link>
      </div>

      {/* Tablet: scrollable pill row */}
      <nav aria-label="Main navigation (tablet)" className="hidden px-4 pb-2 md:flex lg:hidden">
        <ul className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {NAV_LINKS.map((link) => (
            <li key={link.href} className="shrink-0">
              <NavPill href={link.href} active={link.match(pathname)} className="py-1.5">
                {link.label}
              </NavPill>
            </li>
          ))}
        </ul>
      </nav>

      {/* Desktop: wordmark + pills + search + bag */}
      <div className="hidden items-center justify-between gap-6 px-6 py-4 lg:flex">
        <Link href="/" className="font-display text-xl font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring/60 rounded-sm">
          Sutarya<span className="text-terracotta">.</span>
        </Link>
        <nav aria-label="Main navigation">
          <ul className="flex items-center gap-1">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <NavPill href={link.href} active={link.match(pathname)}>
                  {link.label}
                </NavPill>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          <Link
            href="/search"
            aria-label="Search"
            className="flex size-11 items-center justify-center rounded-full text-foreground/80 transition-colors hover:bg-secondary hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <Search className="size-5" aria-hidden="true" />
          </Link>
          <Link
            href="/cart"
            aria-label={`Bag, ${hydrated ? count : 0} ${count === 1 ? "item" : "items"}`}
            className={cn(
              "flex h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
            )}
          >
            <ShoppingBag className="size-4" aria-hidden="true" />
            <span>Bag</span>
            <span
              aria-hidden="true"
              className="min-w-6 rounded-full bg-primary-foreground/20 px-1.5 text-center text-xs font-semibold"
            >
              {hydrated ? count : 0}
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
