# Phase 4 Report — Storefront Catalogue on Real Data

Phase 4 of 8. The storefront now reads the database the admin writes to —
same tables, single source of truth. The Phase 1 filter/sort/paginate layer
is reused unchanged; only the data source moved from sample arrays to
Prisma queries.

## 1. What was built

- `lib/catalog-data.ts` — per-request-cached data access: collections,
  collection-by-slug, catalogue listing (active, non-archanged products with
  active variants), product detail, token search across name / tags /
  material / collection, latest blog posts, product slugs for SSG.
- Home page — DB collections, featured & new arrivals from flags, journal
  section from published posts, Organization JSON-LD, ISR (300s).
- `/collections` — DB collections, ISR.
- `/collections/[slug]` — same URL-driven filter UI over DB products
  (material, weave, size, colour, price buckets with counts, in-stock only,
  sort, pagination), dynamic rendering for instant filter responses.
- `/products/[slug]` — DB detail with variants, gallery, purchase panel,
  specs, care, shipping summary (threshold from settings), related products,
  WhatsApp enquiry (settings number with env fallback), and JSON-LD
  Product (AggregateOffer, availability) + BreadcrumbList. SSG for all
  active products with ISR (300s).
- `/search` — DB-backed search with the debounced search box.
- `sitemap.xml` (products, collections, pages, posts, static routes) and
  `robots.txt` (admin/api/cart/account disallowed).
- Storefront layout — announcement bar and WhatsApp number now come from
  the admin-managed SiteSetting rows (env var only as fallback).
- Neutral placeholder tile for imageless products.

## 2. Requirement checklist (Section O)

| Requirement | Result | Evidence |
| --- | --- | --- |
| I: home — announcement, hero, collection tiles, featured, new arrivals, craft section, trust strip, custom-order CTA, latest posts, footer | PASS | Home renders all sections from DB (runtime probe) |
| I: collection page — heading/description, count, sort (4 modes), filters with counts, URL-driven shareable state, pagination, skeleton loaders | PASS | Filters verified by URL probes in Phase 1; same layer now on DB data; loading.tsx skeletons |
| I: search — debounced, searches name/tags/material/collection, empty state | PASS | `/search?q=kilim` returns DB matches; empty state renders |
| I: product page — gallery, variants, qty, add-to-cart, description, specs, care, shipping/returns, related | PASS | Runtime probe of `/products/sikri-geometric-kilim` |
| I: SEO — unique title/description per page, OG images, canonical URLs, sitemap.xml, robots.txt, JSON-LD Product/BreadcrumbList/Organization, clean slugs | PASS | 48 sitemap URLs; all three JSON-LD types verified in served HTML; canonicals set |
| I: performance — next/image with sizes, lazy below fold, priority hero only, ISR for catalogue | PASS | Cards use `sizes` + lazy by default; hero `priority`; products ISR ● 300s |
| J: single source of truth + immediate reflection | PASS (live) | Verified live: DB name change appeared instantly on dynamic collection and search pages; ISR product page correctly served its cached copy until revalidation (the admin action's `revalidatePath` purges it — E2E with a live session remains for the owner) |
| Sample data clearly marked | PASS | Sample copy/watermarks retained; placeholder tile used when a product has no images |
| Typecheck / lint / build / tests | PASS | tsc clean; eslint 0/0; 41-page build; 43/43 tests |

## 3. Commands run and real output summary

- `bun run typecheck` → 1 error (CollectionTile prop type rejected nullable DB description) → widened the prop type → clean.
- `bun run lint` → 2 unused imports removed → 0/0.
- `bun run build` → 41 pages; products SSG `●` with 5m revalidate; collection/search/admin dynamic `ƒ`.
- Runtime probes: all routes 200; sitemap 48 URLs; JSON-LD Product + AggregateOffer + BreadcrumbList present; robots.txt correct.
- **Live-reflection test (real DB)**: renamed "Sikri Geometric Kilim" → "Sikri LIVE-TEST Kilim" directly in Postgres; the dynamic collection page and search page showed the new name on the very next request; the ISR product page still served the cached copy — exactly the designed behavior (admin actions call `revalidatePath` for immediate purge). Test data reverted and verified restored.
- First reflection attempt used `shortDescription`, which product cards never render — the negative result was a bad test, not a bug; redone with the product name as documented above.

## 4. Known issues and assumptions

1. E2E "admin edits → product page updates instantly" needs a live admin session (Supabase); the revalidation calls exist in every action and ISR semantics were verified live from the DB side.
2. Catalogue filtering runs in-memory over active products (fine for a catalogue of hundreds; a shop with tens of thousands should push facets into SQL — noted for the owner).
3. `generateStaticParams` runs DB queries at build time, so Vercel builds require `DATABASE_URL` (documented; fail-fast otherwise).
4. Search is token-based `contains` matching (no trigram index needed at this scale).

## 5. How to run locally

```bash
bun run db:deploy && bun run db:seed   # once
bun run dev
```

## 6. Next phase

Phase 5 — cart (guest→server merge), wishlist, checkout with server-side
price recomputation, Razorpay (order create, Checkout, signature verify,
idempotent webhook) + COD rules, atomic stock decrement, coupons, order
emails behind a flag, and the Section K.9 unit tests.
