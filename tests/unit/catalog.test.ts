import { describe, expect, it } from "vitest";

import {
  applyFilters,
  applySort,
  buildFacets,
  filtersFromSearchParams,
  filtersToSearchParams,
  paginate,
  sampleCatalog,
} from "@/lib/catalog-view";

const all = sampleCatalog();

describe("catalogue view layer (filters / sort / pagination)", () => {
  it("sample catalogue loads 27 sample products across 9 collections", () => {
    expect(all).toHaveLength(27);
    const collections = new Set(all.map((p) => p.collectionSlug));
    expect(collections.size).toBe(9);
  });

  it("every sample product has at least one variant and a price", () => {
    for (const p of all) {
      expect(p.minPricePaise).toBeGreaterThan(0);
      expect(Number.isInteger(p.minPricePaise)).toBe(true);
      expect(p.defaultVariant.sku).toBeTruthy();
    }
  });

  it("filters by material", () => {
    const jute = applyFilters(all, { ...emptyFilters(), materials: ["Jute"] });
    expect(jute.length).toBeGreaterThan(0);
    expect(jute.every((p) => p.material === "Jute")).toBe(true);
  });

  it("filters by colour (any match)", () => {
    const cream = applyFilters(all, { ...emptyFilters(), colors: ["Cream"] });
    expect(cream.every((p) => p.colors.includes("Cream"))).toBe(true);
  });

  it("in-stock-only excludes out-of-stock products", () => {
    const inStock = applyFilters(all, { ...emptyFilters(), inStockOnly: true });
    const withoutFilter = applyFilters(all, emptyFilters());
    expect(inStock.length).toBeLessThan(withoutFilter.length);
    expect(inStock.every((p) => p.inStock)).toBe(true);
  });

  it("price bucket filters by range", () => {
    const under2k = applyFilters(all, { ...emptyFilters(), priceBucket: "u2000" });
    expect(under2k.every((p) => p.minPricePaise < 200000)).toBe(true);
  });

  it("combined filters intersect", () => {
    const result = applyFilters(all, { ...emptyFilters(), materials: ["Wool"], colors: ["Ivory"] });
    expect(result.every((p) => p.material === "Wool" && p.colors.includes("Ivory"))).toBe(true);
  });

  it("sorts by price ascending and descending", () => {
    const asc = applySort(all, "price-asc").map((p) => p.minPricePaise);
    const desc = applySort(all, "price-desc").map((p) => p.minPricePaise);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    expect(desc).toEqual([...desc].sort((a, b) => b - a));
  });

  it("facet counts include matching products", () => {
    const facets = buildFacets(all);
    const wool = facets.materials.find((m) => m.value === "Wool");
    expect(wool?.count).toBe(applyFilters(all, { ...emptyFilters(), materials: ["Wool"] }).length);
  });

  it("paginates with a bounded page", () => {
    const { items, page, totalPages } = paginate(all, 99);
    expect(page).toBe(totalPages);
    expect(items.length).toBe(all.length % 12 || 12);
    expect(paginate(all, 1).items).toHaveLength(12);
  });

  it("parses and serializes URL params round-trip", () => {
    const sp: Record<string, string> = { material: "Wool,Jute", color: "Ivory", stock: "in", sort: "price-asc", page: "2" };
    const parsed = filtersFromSearchParams(sp);
    expect(parsed.materials).toEqual(["Wool", "Jute"]);
    expect(parsed.colors).toEqual(["Ivory"]);
    expect(parsed.inStockOnly).toBe(true);
    expect(parsed.sort).toBe("price-asc");
    expect(parsed.page).toBe(2);
    const out = filtersToSearchParams(parsed).toString();
    expect(out).toContain("material=Wool%2CJute");
    expect(out).toContain("stock=in");
  });

  it("drops unknown filter values from URLs", () => {
    const parsed = filtersFromSearchParams({ weave: "MAGIC", price: "not-a-bucket", sort: "bogus" });
    expect(parsed.weaves).toEqual([]);
    expect(parsed.priceBucket).toBeNull();
    expect(parsed.sort).toBe("featured");
  });
});

function emptyFilters() {
  return {
    materials: [],
    weaves: [] as never[],
    colors: [],
    sizes: [],
    priceBucket: null,
    inStockOnly: false,
  };
}
