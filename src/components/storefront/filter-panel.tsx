"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import {
  filtersFromSearchParams,
  filtersToSearchParams,
  type CatalogFilters,
  type CatalogSort,
} from "@/lib/catalog-view";

export type Facets = ReturnType<typeof import("@/lib/catalog-view").buildFacets>;

/**
 * Filter panel (spec Section I — collection page). All state lives in the
 * URL, so every filtered view is a shareable link. The panel is rendered
 * inside whichever container the breakpoint provides: desktop sidebar,
 * tablet slide-over or mobile bottom sheet.
 */
export function FilterPanel({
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

  const push = React.useCallback(
    (next: CatalogFilters & { sort?: CatalogSort; page?: number }) => {
      const sp = filtersToSearchParams(next);
      const qs = sp.toString();
      router.push(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
    },
    [basePath, router],
  );

  const setFilters = (partial: Partial<CatalogFilters>) => push({ ...state, ...partial, page: 1 });

  const toggleList = (key: "materials" | "colors" | "sizes", value: string) => {
    const list = state[key];
    setFilters({ [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] });
  };

  const toggleWeave = (value: string) => {
    const weave = state.weaves;
    setFilters({ weaves: weave.includes(value as never) ? weave.filter((v) => v !== (value as never)) : [...weave, value as never] });
  };

  const activeCount =
    state.materials.length +
    state.weaves.length +
    state.colors.length +
    state.sizes.length +
    (state.priceBucket ? 1 : 0) +
    (state.inStockOnly ? 1 : 0);

  return (
    <div className="space-y-5 text-sm">
      <div className="flex items-center justify-between">
        <p className="font-display text-base font-semibold">Filters</p>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={() => router.push(basePath, { scroll: false })}
            className="text-xs font-medium text-terracotta underline-offset-4 hover:underline"
          >
            Clear all ({activeCount})
          </button>
        )}
      </div>
      <p className="text-xs text-muted-foreground" role="status">
        {resultCount} {resultCount === 1 ? "product" : "products"}
      </p>

      <Separator />

      <fieldset>
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Material</legend>
        <ul className="space-y-2">
          {facets.materials.map((f) => (
            <li key={f.value}>
              <label className="flex min-h-9 cursor-pointer items-center gap-2.5">
                <Checkbox
                  checked={state.materials.includes(f.value)}
                  onCheckedChange={() => toggleList("materials", f.value)}
                  aria-label={`Filter by material ${f.value}`}
                />
                <span className="flex-1">{f.value}</span>
                <span className="text-xs text-muted-foreground">{f.count}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <Separator />

      <fieldset>
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Weave</legend>
        <ul className="space-y-2">
          {facets.weaves.map((f) => (
            <li key={f.value}>
              <label className="flex min-h-9 cursor-pointer items-center gap-2.5">
                <Checkbox
                  checked={state.weaves.includes(f.value as never)}
                  onCheckedChange={() => toggleWeave(f.value)}
                  aria-label={`Filter by weave ${f.label}`}
                />
                <span className="flex-1">{f.label}</span>
                <span className="text-xs text-muted-foreground">{f.count}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <Separator />

      <fieldset>
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Size</legend>
        <ul className="space-y-2">
          {facets.sizes.map((f) => (
            <li key={f.value}>
              <label className="flex min-h-9 cursor-pointer items-center gap-2.5">
                <Checkbox
                  checked={state.sizes.includes(f.value)}
                  onCheckedChange={() => toggleList("sizes", f.value)}
                  aria-label={`Filter by size ${f.value}`}
                />
                <span className="flex-1">{f.value}</span>
                <span className="text-xs text-muted-foreground">{f.count}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <Separator />

      <fieldset>
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Colour</legend>
        <ul className="space-y-2">
          {facets.colors.map((f) => (
            <li key={f.value}>
              <label className="flex min-h-9 cursor-pointer items-center gap-2.5">
                <Checkbox
                  checked={state.colors.includes(f.value)}
                  onCheckedChange={() => toggleList("colors", f.value)}
                  aria-label={`Filter by colour ${f.value}`}
                />
                <span className="flex-1">{f.value}</span>
                <span className="text-xs text-muted-foreground">{f.count}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <Separator />

      <fieldset>
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Price</legend>
        <ul className="space-y-2">
          {facets.prices.map((f) => (
            <li key={f.value}>
              <label className="flex min-h-9 cursor-pointer items-center gap-2.5">
                <Checkbox
                  checked={state.priceBucket === f.value}
                  onCheckedChange={(checked) =>
                    push({ ...state, priceBucket: checked ? f.value : null, page: 1 })
                  }
                  aria-label={`Filter by price ${f.label}`}
                />
                <span className="flex-1">{f.label}</span>
                <span className="text-xs text-muted-foreground">{f.count}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <Separator />

      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="in-stock-only">In stock only</Label>
        <Switch
          id="in-stock-only"
          checked={state.inStockOnly}
          onCheckedChange={(checked) => push({ ...state, inStockOnly: checked, page: 1 })}
        />
      </div>
    </div>
  );
}
