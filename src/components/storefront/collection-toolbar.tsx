"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { FilterPanel, type Facets } from "@/components/storefront/filter-panel";
import { filtersFromSearchParams, filtersToSearchParams } from "@/lib/catalog-view";
import { SORT_OPTIONS } from "@/lib/constants";

/**
 * Sort dropdown + responsive filter triggers.
 * Mobile (<768px): filter bottom sheet. Tablet (768–1023px): slide-over
 * drawer. Desktop: the sidebar in the page layout renders FilterPanel
 * directly; this component renders nothing extra for filters on lg+.
 */
export function CollectionToolbar({
  basePath,
  facets,
  currentParams,
  resultCount,
}: {
  basePath: string;
  facets: Facets;
  currentParams: Record<string, string | string[] | undefined>;
  resultCount: number;
}) {
  const router = useRouter();
  const state = filtersFromSearchParams(currentParams);

  const setSort = (sort: string) => {
    const sp = filtersToSearchParams({ ...state, sort: sort as never, page: 1 });
    const qs = sp.toString();
    router.push(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
  };

  const activeCount =
    state.materials.length +
    state.weaves.length +
    state.colors.length +
    state.sizes.length +
    (state.priceBucket ? 1 : 0) +
    (state.inStockOnly ? 1 : 0);

  const panel = (
    <FilterPanel basePath={basePath} facets={facets} currentParams={currentParams} resultCount={resultCount} />
  );

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
        {resultCount} {resultCount === 1 ? "product" : "products"}
      </p>

      <div className="flex items-center gap-2">
        {/* Mobile: bottom sheet */}
        <Drawer>
          <DrawerTrigger asChild>
            <Button variant="outline" size="sm" className="md:hidden">
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              Filters
              {activeCount > 0 && (
                <span className="rounded-full bg-terracotta px-1.5 text-[10px] font-semibold text-terracotta-foreground">
                  {activeCount}
                </span>
              )}
            </Button>
          </DrawerTrigger>
          <DrawerContent className="max-h-[85vh] overflow-y-auto">
            <DrawerHeader>
              <DrawerTitle className="sr-only">Product filters</DrawerTitle>
            </DrawerHeader>
            <div className="px-5 pb-6">{panel}</div>
          </DrawerContent>
        </Drawer>

        {/* Tablet: slide-over */}
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" size="sm" className="hidden md:inline-flex lg:hidden">
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              Filters
              {activeCount > 0 && (
                <span className="rounded-full bg-terracotta px-1.5 text-[10px] font-semibold text-terracotta-foreground">
                  {activeCount}
                </span>
              )}
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="overflow-y-auto">
            <SheetHeader>
              <SheetTitle className="sr-only">Product filters</SheetTitle>
            </SheetHeader>
            <div className="px-5 pb-6">{panel}</div>
          </SheetContent>
        </Sheet>

        <Select value={state.sort} onValueChange={setSort}>
          <SelectTrigger className="h-9 w-44" aria-label="Sort products">
            <SelectValue placeholder="Sort" />
          </SelectTrigger>
          <SelectContent>
            {SORT_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
