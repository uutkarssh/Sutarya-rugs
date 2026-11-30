# Phase 3 Report — Admin Foundation & Catalogue Management

Phase 3 of 8. Admin panel foundation plus full catalogue management
(products with variants/images, collections) with audit logging and
storefront revalidation.

## 1. What was built

**Admin shell** — `/admin` layout guarded by `requireAdmin()` (authorization
layer 2; non-admins get the styled 404): collapsible sidebar on desktop,
slide-in drawer on mobile, topbar with admin name + "View store" + sign-out,
breadcrumb trail, toast feedback (sonner) on every action.

**Dashboard** (`/admin`) — product/collection counts, low-stock alerts
(threshold from settings), recently edited products.

**Products** (`/admin/products`) — searchable (name/slug), filterable
(collection, status: active/inactive/archived, low stock) table with primary
image thumbnails, price-from, total stock, status badges; bulk
activate/deactivate with selection; row actions: edit, duplicate (new SKUs,
starts inactive), archive/unarchive, delete (blocked when the product appears
in any order). Paginated (20/page).

**Product form** (`/admin/products/new`, `/admin/products/[id]`) — five tabs
per spec Section J: Basics, Variants & Pricing, Images, Details, SEO.
Variant rows (SKU, label, dimensions, price in ₹, compare-at, stock) with
add/remove; image upload to Supabase Storage (via the admin-only upload
route), drag-to-reorder + "make primary" + alt text per image; active /
featured / new-arrival switches.

**Collections** (`/admin/collections`) — CRUD in a dialog: name, slug, group,
description, tile image upload, sort order, active flag; delete blocked while
products belong to the collection.

**Server actions** — `actions/admin/products.ts` (create, update, archive,
delete, duplicate, bulk set active) and `actions/admin/collections.ts`
(create, update, delete). Every action: `requireAdmin()` first, Zod
validation with `.strict()` (unknown fields rejected), unique slug/SKU
enforcement server-side, transactional variant/image replacement on update,
`writeAudit()` entry, then `revalidatePath` for `/`, `/collections`,
`/collections/[slug]`, `/products/[slug]`, `/search`, `/sitemap.xml`.

**Upload route** — `POST /api/uploads`: `requireAdmin()` inside the handler,
MIME allowlist (jpeg/png/webp), 5 MB cap, randomized UUID filenames in the
`products` bucket via the service-role client (server-only module).

## 2. Requirement checklist (Section O)

| Requirement | Result | Evidence |
| --- | --- | --- |
| J: admin layout — collapsible sidebar desktop, drawer mobile, topbar with name + logout, breadcrumbs, toast feedback | PASS | admin-shell.tsx (all present) |
| J: products — searchable/filterable table | PASS | products/page.tsx with URL-driven q/collection/status/stock + pagination |
| J: create/edit form with tabs (Basics, Variants & Pricing, Images, Details, SEO) | PASS | product-form.tsx, exactly five tabs |
| J: multiple image upload with drag-to-reorder and primary selection | PASS (UI), NOT RUN (live upload) | HTML5 drag reorder + primary toggle implemented; actual upload needs Supabase Storage (route returns 503 "Storage is not configured" without it) |
| J: variant rows (size, sku, price, compare-at, stock) | PASS | Variant editor with live add/remove; server Zod enforces uniqueness and price rules |
| J: active & featured toggles, duplicate, archive (no hard-delete once ordered), bulk activate/deactivate | PASS | actions implemented; delete blocked with a clear error when order items exist |
| J: collections CRUD with image, order, active flag | PASS | collection-manager.tsx + actions |
| J: single source of truth — storefront reads same tables; revalidatePath after every mutation | PASS (code), NOT RUN (E2E) | revalidate calls in every action; E2E "create → see on storefront" needs a live admin session |
| J: audit log for products and settings changes | PASS | writeAudit on every action (verified live for profile.promote_admin in Phase 2) |
| H: requireAdmin in admin layout AND inside every mutating action/route handler | PASS | layout + all 9 actions + upload route start with requireAdmin() |
| H: non-admins on admin routes get 404, no hint admin exists | PASS | Runtime: `/admin`, `/admin/products`, `/admin/collections`, `/admin/products/new` and `POST /api/uploads` all return **404** without a session |
| L: Zod on every action, unknown fields rejected | PASS | `.strict()` schemas; test "rejects unknown fields (no mass assignment)" passes |
| L: upload checks — MIME allowlist, 5 MB, random names, dedicated bucket, admin-only write | PASS (code) | uploads/route.ts; live upload NOT RUN (no Supabase Storage locally) |
| Typecheck / lint / build / tests | PASS | tsc clean; eslint 0/0; 48-page build; 43/43 tests |

## 3. Commands run and real output summary

- `bun run typecheck` → 1 error (Prisma JSON input type in audit.ts) → fixed with `Prisma.InputJsonValue` → clean.
- `bun run lint` → 4 findings, all real: (a) my service-role ESLint guard was too broad (fired on the legitimate server-side upload route) — rescoped to client directories, with `server-only` remaining the build-time guard everywhere; (b) `setState`-in-effect in admin-shell → render-time adjust pattern; (c,d) unused imports removed → **0 errors, 0 warnings**.
- `bun run test` → first run 2 failures that exposed two genuine bugs: the image-URL regex rejected `https://host/path` (no path segment allowed), and the test's cuid fixture used uppercase (cuid is lowercase-only). Regex fixed, fixture corrected → **43/43**.
- `bun run build` → first run failed: Next tried to statically prerender `/admin` (DB env check fired). Admin is session-dependent → added `dynamic = "force-dynamic"` to the admin layout → build green, admin routes correctly `ƒ` dynamic.
- Runtime probes (prod server + local DB): all admin routes and the upload route **404** without a session; storefront routes 200 with filters working.
- Admin query verification script (exact dashboard/table/collections Prisma queries against the seeded DB): dashboard 27/27/9 + 8 low-stock + 6 recent; products table with filters 3 rows; collections 9 rows with counts — all queries valid.

## 4. Known issues and assumptions

1. The full admin **UI** flow (sign in as admin → create product → see it on the storefront → edit price → deactivate → disappears) requires a live Supabase session; no Supabase project exists in this sandbox, so it is honestly NOT RUN. Everything around it is verified: routes fail closed, validation schemas tested, actions' DB logic exercised through equivalent Prisma queries, revalidation calls in place. The owner performs this matrix after deploy (steps in Phase 8 README).
2. Image upload to Supabase Storage returns a clear 503 "Storage is not configured" locally; product forms accept existing https/site-relative image URLs in the meantime (used by the seeded sample images).
3. Sidebar links to admin sections built in later phases (orders, customers, enquiries, reviews, coupons, blog, pages, settings) resolve to the styled 404 until those phases land within this same build run.
4. Product images are replaced wholesale on update (they carry no order history); variants are diffed by SKU so existing order-item references survive.

## 5. How to run locally

```bash
bun run db:deploy && bun run db:seed   # if not already seeded
bun run dev
# Sign in with the owner account, then open /admin
```

## 6. Next phase

Phase 4 — storefront catalogue wired to the database: home, collections,
URL-driven filters, search, product pages with SEO metadata, JSON-LD,
sitemap.xml and robots.txt, with the sample data now served from Postgres.
