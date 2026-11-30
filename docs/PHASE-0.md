# Sutarya Rugs — Phase 0: Reference Analysis & Project Plan

Status: COMPLETE — awaiting owner approval before Phase 1.
No feature code has been written (per Section P, Phase 0).

---

## 1. Project summary

Sutarya Rugs is a production-grade e-commerce website for handwoven rugs, carpets and
handicrafts from Bhadohi, Uttar Pradesh, selling in INR to the Indian market. It comprises
a fast, mobile-first storefront (nine fixed collections, filters, search, cart, guest
checkout, Razorpay + COD, order tracking, wishlist, reviews, blog, content pages) and a
complete admin panel (products with variants/images, orders with allowed status
transitions, customers, enquiries, review moderation, coupons, blog, pages, settings,
audit log). Stack: Next.js 16 App Router + TypeScript strict, Tailwind 4 + shadcn/ui,
Supabase (Auth via @supabase/ssr, Postgres via Prisma, Storage), Razorpay, Zod + React
Hook Form, deployed on Vercel free tier. All money is stored as integer paise. Security
is layered: middleware, `requireAdmin()` in admin layout, and `requireAdmin()` inside
every mutating server action / route handler, plus RLS on all tables.

## 2. Reference Analysis — Apna-Baithak (commit a28761d, max 40 lines)

1. **Stack/versions**: bun package manager (`bun.lock`); Next.js ^16.1.1 (App Router), React 19, TS 5, Tailwind CSS 4 (CSS-first tokens in `globals.css` via `@theme inline`; the legacy `tailwind.config.ts` is vestigial), shadcn/ui "new-york" style with the full Radix primitive set + lucide icons; Prisma 6.11 with `@prisma/adapter-libsql` on Turso/SQLite; `@supabase/ssr` 0.12 + `supabase-js` 2.116 used for Auth and Storage only; zod 4 and react-hook-form declared in deps but unused in `src/`; no test runner; heavy extras (framer-motion, recharts, leaflet, pdf-lib, embla, dnd-kit, next-auth [unused], next-intl [unused], `z-ai-web-dev-sdk`, @mdxeditor, custom Telegram + Gemini libs) and dual PWA (two manifests + service workers).
2. **Folder structure**: `src/app` — public site is a single `page.tsx` rendering one big client SPA component; `admin/{layout,page}.tsx`; ~40 API route handlers under `src/app/api/**`. `src/components` — `admin/` (6 large client components), `apna/` (storefront shell + `views/` with 13 view components), `brand/`, `providers/`, `pwa/`, `ui/` (shadcn). `src/lib` — 15 modules (`db`, `supabase-client`, `supabase-server`, `admin-guard`, `constants`, `format`, `storage`, `telegram`, `gemini`, `upi`, `receipt-pdf`, `geo`, `types`). Plus `prisma/`, `scripts/` (diagnostics), `public/` (brand assets, fonts, service workers). No README, no `.env.example`, no middleware, no tests.
3. **Admin layout & navigation**: not multi-page — `/admin` is one client page: `AdminAuthProvider` → `AdminGate` (loading spinner → `AdminLogin` → `AdminDashboard`). The dashboard is a single 1532-line tabbed component (Orders / Menu / Reviews / UPI / Stats) with `order-detail-modal` and `sales-analytics` (recharts). `admin/layout.tsx` only overrides PWA metadata; the admin is separately installable as a PWA and is usable from a phone via tabs.
4. **Product CRUD**: REST handlers `api/admin/menu/items` (+ `[id]`, `[id]/images`) and `api/admin/menu/categories` (+ `[id]/icon`), each guarded by `isAdminAuthorized(req)`. The dashboard calls them with `fetch()`. Images arrive as dataUrl/url arrays (max 5) or are uploaded server-side to Supabase Storage (service role, randomised paths, public bucket). Slugs: `slugify(name)` with timestamp fallback; images created as nested writes.
5. **How admin changes reach the public site**: no propagation mechanism exists or is needed today — the storefront is a client SPA that fetches `/api/menu/*` live on every view render. Zero server components, zero `use server` actions, zero `revalidatePath`/`revalidateTag` (verified by grep). Sutarya's server-rendered catalogue requires explicit revalidation after every admin mutation.
6. **Auth (current)**: customers use Supabase email/password through a cookie-based `@supabase/ssr` browser client (autoRefreshToken, detectSessionInUrl) and a server client that reads the cookie jar (with Bearer-header fallback); the `Customer` mirror row is created/linked-by-email idempotently in `api/auth/me`. There is NO `middleware.ts` — no server-side session refresh and no route protection. Admin auth is NOT Supabase: hardcoded env credentials (with a fallback password committed in source) → sets an httpOnly cookie `ab_admin=1` for 12h; every admin API route merely checks that cookie equals `'1'`.
7. **shadcn/ui components used**: the full Radix set (accordion … tooltip), sonner toasts, vaul drawer, chart wrapper, breadcrumbs, skeletons.
8. **Weaknesses / bugs found**: (a) CRITICAL — admin authorisation is a cookie whose value is the public constant `'1'`; anyone can `curl -H 'Cookie: ab_admin=1'` and get full admin API access, and the fallback admin password is committed in the repo; (b) no middleware, so no edge session refresh or protected routes; (c) no Zod anywhere — request bodies parsed as `any` with hand-rolled checks, including one dead check (`ORDER_STATUSES.includes('NEW')` is always true); (d) ESLint config disables ~25 rules (`no-explicit-any`, `no-unused-vars`, `exhaustive-deps`, …) and `noImplicitAny: false` weakens strict TS; (e) zero tests and no CI; (f) SPA storefront means no SSR, no SEO, no per-route metadata; (g) no security headers in `next.config.ts`; `output: 'standalone'` + build copy scripts are unnecessary friction on Vercel; `reactStrictMode: false`; (h) money stored as whole-rupee Int (not paise), no variant/stock/coupon models, checkout has no transaction or atomic stock decrement (acceptable for food, wrong for rugs); (i) no rate limiting on login/checkout; (j) several unused dependencies inflate the bundle; (k) no README or `.env.example` — onboarding requires archaeology.
9. **Good patterns worth keeping**: server-side price recomputation at checkout; order-number generation via MAX+1 with retry on Prisma P2002 (with a documented count-based bug they already fixed); Supabase client split with a `server-only` service-role module; oklch CSS variables exposed through `@theme inline`; `next/font` variable wiring; `slugify`/`rupees` helpers; mobile UX patterns (bottom nav, sticky cart bar, qty stepper, skeleton loaders); sonner toast feedback on every admin action.

## 3. What will be reused vs. changed

**Reuse (patterns & conventions, not content):**
- bun as package manager; Next.js 16 / React 19 / Tailwind 4 / shadcn-ui "new-york" / lucide major versions (Section C rule 4).
- Repo layout conventions: `src/app`, `src/components/{ui,admin,...}`, `src/lib`, `src/hooks`, `prisma/`, `scripts/`.
- The Supabase client split (browser / server / service-role with `server-only` guard).
- CSS-first design tokens (`@theme inline` + CSS variables) and `next/font` wiring.
- Server-side price recomputation and the MAX+1 order-number pattern with P2002 retry.
- Mobile UX components: bottom navigation, sticky add-to-cart bar, quantity stepper, skeletons; sonner toasts; admin stat cards / tabs / detail modal conventions.

**Change (and why):**
- Database: Turso/SQLite via libSQL adapter → Supabase Postgres via Prisma with pooled `DATABASE_URL` + `DIRECT_URL` for migrations (Section D fixes this).
- Admin authorisation: hardcoded credentials + forgeable cookie → Supabase session + `Profile.role`, protected in three layers (middleware redirect, `requireAdmin()` in admin layout, `requireAdmin()` inside every mutating action/handler); non-admins get 404/403.
- Add `src/middleware.ts` for session-cookie refresh and the first admin guard layer (absent in reference).
- Storefront: single client SPA → real server-rendered App Router routes with metadata, ISR and revalidation; admin mutations call `revalidatePath`/`revalidateTag`.
- Validation: hand-rolled checks → Zod schemas shared by client and server on every input.
- Money: whole rupees → integer paise with edge formatting (INR now, second currency later).
- Data model: food models (Category/MenuItem/isVeg/prepTime) → full Section G e-commerce schema with variants, stock, coupons, moderated reviews, enquiries, blog, pages, settings, audit log.
- Payments: UPI-screenshot + Gemini verification → Razorpay order creation, client Checkout, server signature verification, idempotent webhook, COD rules.
- Quality gates: full TS strict (`noImplicitAny: true`), ESLint rules re-enabled targeting zero warnings, vitest unit tests for Section K.9, security headers in `next.config.ts`, `.env.example`, README.
- Dropped (with reason): PWA/service workers (not in spec, saves weight), leaflet/maps, Telegram bot, Gemini, pdf-lib receipts (printable HTML invoice/packing slip instead), next-auth, next-intl, `z-ai-web-dev-sdk`, @mdxeditor (simple sanitised markdown instead), framer-motion (spec motion budget met with CSS transitions).

## 4. Proposed folder structure (final, subject to approval)

```
Sutarya-rugs/                          <- https://github.com/uutkarssh/Sutarya-rugs
|- .env.example                        # every variable, commented (Section M)
|- .gitignore                          # node_modules, .next, .env*, etc.
|- README.md                           # setup, env, deploy, owner's guide (Phase 8)
|- components.json                     # shadcn "new-york", same aliases as reference
|- eslint.config.mjs                   # strict: no blanket rule disables
|- next.config.ts                      # security headers, Supabase storage image host
|- package.json                        # bun; Next 16, React 19, Tailwind 4 majors kept
|- postcss.config.mjs
|- tsconfig.json                       # full strict mode
|- vitest.config.ts                    # unit tests (Section K.9)
|- docs/
|   \- PHASE-0.md                      # this document
|- prisma/
|   |- schema.prisma                   # Postgres, all Section G models
|   |- migrations/                     # first migration
|   \- seed.ts                         # 9 collections, pages, settings, SAMPLE products
|- scripts/
|   |- create-admin.ts                 # first admin from ADMIN_EMAIL
|   \- verify-*.ts                     # per-phase verification scripts
|- tests/
|   \- unit/                           # pricing, coupons, stock, transitions,
|                                      # signature verification, idempotency
|- public/
|   \- brand/                          # favicon set, og-default.jpg
\- src/
   |- middleware.ts                    # session refresh + /admin guard (layer 1)
   |- app/
   |   |- layout.tsx                   # fonts (Plus Jakarta Sans + Inter), providers
   |   |- globals.css                  # tokens: #EFEDE8 bg, #141414 ink, #C4562D accent
   |   |- robots.ts  sitemap.ts
   |   |- not-found.tsx  error.tsx  loading.tsx
   |   |- (storefront)/
   |   |   |- layout.tsx               # announcement bar, header, footer, bottom nav,
   |   |   |                           # WhatsApp float
   |   |   |- page.tsx                 # home
   |   |   |- collections/page.tsx
   |   |   |- collections/[slug]/page.tsx      # filters, sort, pagination
   |   |   |- products/[slug]/page.tsx         # gallery, variants, reviews, related
   |   |   |- search/page.tsx
   |   |   |- cart/page.tsx
   |   |   |- checkout/page.tsx
   |   |   |- order/[orderNumber]/page.tsx     # confirmation
   |   |   |- track-order/page.tsx
   |   |   |- wishlist/page.tsx
   |   |   |- custom-order/page.tsx
   |   |   |- wholesale/page.tsx
   |   |   |- blog/page.tsx
   |   |   |- blog/[slug]/page.tsx
   |   |   |- pages/[slug]/page.tsx            # DB-backed content pages
   |   |   |- (auth)/
   |   |   |   |- login/page.tsx  signup/page.tsx
   |   |   |   |- forgot-password/page.tsx  reset-password/page.tsx
   |   |   |   \- auth/callback/route.ts
   |   |   \- account/
   |   |       |- layout.tsx  page.tsx
   |   |       |- orders/page.tsx  orders/[id]/page.tsx
   |   |       \- addresses/page.tsx  profile/page.tsx
   |   |- admin/
   |   |   |- layout.tsx               # requireAdmin() (layer 2), collapsible sidebar,
   |   |   |                           # mobile drawer, topbar, breadcrumbs
   |   |   |- page.tsx                 # dashboard
   |   |   |- products/page.tsx  products/new/page.tsx  products/[id]/page.tsx
   |   |   |- collections/page.tsx
   |   |   |- orders/page.tsx  orders/[id]/page.tsx
   |   |   |- customers/page.tsx
   |   |   |- enquiries/page.tsx
   |   |   |- reviews/page.tsx
   |   |   |- coupons/page.tsx
   |   |   |- blog/page.tsx
   |   |   |- pages/page.tsx
   |   |   \- settings/page.tsx
   |   \- api/
   |       |- webhooks/razorpay/route.ts       # signature-verified, idempotent
   |       |- search/suggest/route.ts          # debounced suggestions
   |       \- uploads/route.ts                 # admin-only image upload
   |- actions/                          # 'use server' — each with auth + Zod
   |   |- admin/                        # products, collections, orders, coupons,
   |   |                                # reviews, enquiries, blog, pages, settings
   |   \- storefront/                   # cart, wishlist, reviews, enquiries, checkout
   |- components/
   |   |- ui/                           # shadcn primitives (same set as reference)
   |   |- layout/                       # site-header, mobile-bottom-nav, footer,
   |   |                                # filter-sidebar, filter-sheet/drawer
   |   |- storefront/                   # product-card, collection-tile, sort-select,
   |   |                                # gallery, specs-table, reviews-section,
   |   |                                # related-products, sticky-add-to-cart, qty-stepper
   |   |- home/                         # hero, collection-grid, craft-section,
   |   |                                # trust-strip, featured-rail
   |   |- admin/                        # sidebar, topbar, data-table, stat-card,
   |   |                                # product-form (tabbed), variant-editor,
   |   |                                # image-manager (drag reorder), status-select
   |   \- providers/                    # cart, wishlist, toast providers
   |- lib/
   |   |- supabase/                     # browser.ts, server.ts, admin.ts (service role,
   |   |                                # server-only), middleware.ts
   |   |- auth/                         # require-admin.ts, session.ts, profile.ts
   |   |- db.ts                         # Prisma singleton (plain Postgres, no adapter)
   |   |- money.ts                      # paise <-> INR formatting (single source)
   |   |- slug.ts  constants.ts  utils.ts
   |   |- pricing/                      # totals.ts, shipping.ts (weight bands),
   |   |                                # coupons.ts — server-side only
   |   |- razorpay.ts                   # order create, signature verify, webhook verify
   |   |- email.ts                      # notifyOrder() behind RESEND_ENABLED flag
   |   |- audit.ts                      # AuditLog writer
   |   |- rate-limit.ts                 # DB-backed IP sliding window (serverless-safe)
   |   |- markdown.ts                   # sanitised markdown renderer
   |   \- validation/                   # Zod schemas shared client + server
   |       |- product.ts  checkout.ts  enquiry.ts  review.ts  auth.ts ...
   \- hooks/                            # use-cart, use-debounce, use-media-query,
                                        # use-toast (from reference conventions)
```

## 5. Confirmed assumptions (one line each, safest default chosen)

1. Guest cart lives in localStorage and merges into the server Cart on login (Section G wording); the Cart table is used for authenticated users.
2. Wishlist requires an account (WishlistItem is tied to a Profile).
3. Shipping at launch: admin-configured weight bands + free-shipping threshold; pincode/state overrides deferred (Section Q).
4. Rate limiting: DB-backed IP sliding window (no external vendor; works on Vercel). Limits: login/signup 5/min, password reset 3/min, contact/enquiry 5/min, checkout 10/min per IP.
5. Seed products are marked "SAMPLE" in name and description; placeholder images are neutral generated tiles until the owner supplies real photos.
6. One clearly-marked sample blog post is seeded so the home "latest posts" section renders; it is deletable from admin.
7. Phone validation: Indian 10-digit starting 6-9; pincode: 6-digit format check (no courier API at launch; manual fulfilment per Section Q).
8. Guest orders are linked to an account created later with the same email (mirrors reference behaviour) — this grants review rights for delivered purchases.
9. Product hard-delete is only allowed when the product has never been ordered; otherwise archive (Section J).
10. Owner signs in through the normal `/login` page, then visits `/admin`; anonymous or non-admin visits to `/admin/*` return 404 (no admin login page that hints admin exists).
11. UI language is English only at launch; all code/comments/docs in English.
12. No PWA / service workers (not in spec).
13. `NEXT_PUBLIC_SITE_URL` placeholder = `https://sutaryarugs.in` until the owner confirms the real domain.
14. All timestamps stored UTC; displayed in IST (Asia/Kolkata). Order numbers use the IST year: `SR-YYYY-NNNNNN`.
15. Razorpay webhook and verify endpoints are the only payment-trust sources; the checkout client never sends amounts to trust.

## 6. Open questions & risks for the owner

1. **UI screenshots not received** — only the PDF arrived. Please re-attach the two screenshots (desktop listing + mobile grid/product page) before Phase 1, or confirm I should match the written description in Section E.
2. **Credentials needed (send privately, never commit)**: Phase 2 — Supabase project URL, anon key, service-role key, pooled + direct DB URLs, Google OAuth credentials (for Google sign-in). Phase 5 — Razorpay test/live key id + secret, webhook secret. Optional — Resend API key and from-address.
3. **Supabase auth emails**: the free tier's built-in SMTP is heavily rate-limited; configure custom SMTP in Supabase before real traffic (verification + password reset emails).
4. **Supabase project pausing**: free projects pause after inactivity (Section Q) — a paid tier or regular pings needed before going live.
5. **GitHub security**: the classic PAT was shared in chat and the repo is public. I will never commit it or any `.env` file; recommend rotating the token after setup or replacing it with a fine-grained token scoped to this repo only.
6. **Lighthouse targets** (Section N) can only be measured against a deployed URL; until the first Vercel preview exists they will be reported NOT RUN (or as local approximations, clearly labelled).
7. **Browser E2E tests**: plan is vitest unit tests + scripted HTTP-level API tests + manual matrix via dev server; if you want true browser E2E (Playwright), say so and it will be added in Phase 8.
8. Reference repo quirks (UPI/Gemini/Telegram flows, PWA) are dropped entirely — confirm.

## 7. Verification report (Section O format, Phase 0)

**What was built**: this document, repo `.gitignore`, updated `README.md`. No feature code (rule respected).

**Requirement checklist**

| Requirement | Result | Evidence |
| --- | --- | --- |
| C.1 Read whole reference repo (package.json, prisma, configs, src tree) | PASS | All key files opened and quoted in Section 2 |
| C.2 Reference Analysis <= 40 lines | PASS | Section 2 = 9 dense numbered points, < 40 lines |
| C.3 State reuse vs change | PASS | Section 3 |
| C.4 Keep package manager + majors (bun, Next 16, React 19, Tailwind 4) | PASS | bun 1.3.14 present in build env; versions recorded |
| P Phase 0: folder structure + confirmed assumptions, no feature code | PASS | Sections 4-5; repo file list shows docs/config only |
| PDF fully read top to bottom | PASS | 13/13 pages extracted and reviewed |
| Two UI screenshots matched | NOT RUN | Screenshots never arrived — flagged in 6.1 |
| Reference repo accessible | PASS | Cloned at commit a28761d |

**Commands run and real output**
- `git clone https://github.com/uutkarssh/Apna-Baithak-` → cloned, HEAD a28761d.
- Read: `package.json`, `prisma/schema.prisma`, `next.config.ts`, `tailwind.config.ts`, `components.json`, `tsconfig.json`, `eslint.config.mjs`, admin layout/page, admin-auth/login, admin CRUD + checkout + auth/me routes, `lib/*`, `globals.css`, views listing.
- `grep` for `use server`, `revalidatePath|revalidateTag`, zod imports, test files → zero matches each (zod absent from src despite being a dependency).
- `bun --version` → 1.3.14; `node --version` → v24.22.3.
- `git ls-remote` on Sutarya-rugs → HEAD 8a73dfc (empty public repo).

**Known issues & assumptions**: see Sections 5-6.

**Steps for the owner**: nothing to run yet — approve this document (and answer Section 6) to unlock Phase 1.

**Next phase**: Phase 1 — project setup, design tokens, fonts, layout shell, navigation at all breakpoints, shared UI components, static pages with clearly-marked dummy data; visual match to screenshots (needed!). I need: the two screenshots and your approval of this folder structure.
