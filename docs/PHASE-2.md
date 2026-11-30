# Phase 2 Report — Prisma Schema, Migrations, Seed, Supabase Auth, RLS

Phase 2 of 8. Verified against a real PostgreSQL 19 instance provisioned locally
in the build sandbox (embedded binaries) so migrations, seed and scripts were
actually RUN — not just written.

## 1. What was built

**Data model** — `prisma/schema.prisma` with every Section G model plus the
models the spec's features require: Profile (id = Supabase user id, role
CUSTOMER/ADMIN), Address, Collection, Product, ProductVariant (sku, pricePaise,
stock), ProductImage, Cart/CartItem, WishlistItem, Order (address snapshot JSON,
all totals in paise, full status/payment enums), OrderItem (purchase snapshot,
SetNull on variant deletion), Payment (unique razorpayPaymentId for idempotency),
OrderEvent (status timeline), Review (one per profile+product, moderation),
Coupon, Enquiry, BlogPost, SitePage, SiteSetting (JSON key-value), AuditLog,
RateLimitBucket (serverless-safe fixed-window limiter). cuid() ids, timestamps
and indexes throughout.

**Migration** — `prisma/migrations/20261130145519_init/migration.sql`, applied
to the local database via `prisma migrate dev`.

**Seed** — `prisma/seed.ts` (idempotent upserts): 9 collections, 27 SAMPLE
products with 47 variants + 81 marked sample images, 12 real content pages
(about, story, craftsmanship, FAQ, contact, 5 policies, site map — original
copy, no lorem ipsum), 1 clearly-marked sample blog post, 5 setting groups
(store, announcement, shipping weight bands, COD rules, low-stock threshold).
Verified by `scripts/verify-seed.ts`.

**Auth** — Supabase split per the official @supabase/ssr pattern:
`lib/supabase/browser.ts` (cookie browser client), `lib/supabase/server.ts`
(request-bound server client), `lib/supabase/admin.ts` (service role, guarded
by `server-only` + ESLint import ban), `lib/supabase/middleware.ts` (session
refresh + admin layer 1). `src/middleware.ts` wires it. Pages: `/login` (with
Google), `/signup` (email verification), `/forgot-password`, `/reset-password`,
`/auth/callback` (code exchange + idempotent `ensureProfile`). Shared Zod
schemas in `lib/validation/auth.ts` (email/password rules, Indian mobile
normalization, pincode format).

**Authorization** — `lib/auth/session.ts` (cached session+profile),
`lib/auth/require-admin.ts` (layers 2 & 3: admin layout + every mutating
action; non-admins get the styled 404), `lib/auth/profile.ts` (idempotent
profile upsert; never touches role). `scripts/create-admin.ts` promotes an
existing Profile by ADMIN_EMAIL and writes an audit log entry.

**Security** — `supabase/rls.sql` (RLS enabled on all 21 application tables,
no permissive policies = deny-by-default for the anon key; REVOKE from
anon/authenticated; products+enquiries storage buckets with public-read
policies only). `lib/env.ts` fail-fast checks for every variable group.
`scripts/verify-env.ts` prints PASS/WARN/FAIL for all 14 variables.

## 2. Requirement checklist (Section O)

| Requirement | Result | Evidence |
| --- | --- | --- |
| G: all models with cuid ids, timestamps, indexes; money as integer paise | PASS | schema.prisma; verified by `prisma validate` + migration |
| G: seed with 9 collections, default pages, shipping settings, 3–4 sample products per collection clearly marked | PASS | `bun run db:seed` + `verify-seed.ts`: 9/27/47/81/12/1/5 rows; every product description says "Sample product — replace from admin"; images watermarked |
| N.1: prisma validate + migrate run cleanly on a fresh database | PASS | validate: "valid 🚀"; `migrate dev --name init` applied to fresh local PG 19 |
| H: customer auth — email+password, verification, Google, reset | PASS (code), NOT RUN (live flow) | Pages implemented per official pattern and verified to render + hydrate (browser snapshot of /login shows all fields); the live signup/login/Google/reset flows need a real Supabase project — owner must verify after adding credentials |
| H: @supabase/ssr browser/server clients + middleware refreshing session cookie | PASS (code), NOT RUN (live session) | middleware-guard unit test passes; live session refresh needs Supabase |
| H: Profile row on first login (idempotent upsert in auth callback) | PASS (code), NOT RUN (live) | `ensureProfile` handles create/link-by-email; exercised only via create-admin test profile |
| H: first admin created by script reading ADMIN_EMAIL, documented | PASS | create-admin E2E: CUSTOMER → ADMIN, audit log `profile.promote_admin`, idempotent re-run |
| H: 3-layer /admin protection | PASS (layer 1 tested), NOT RUN (layers 2–3 live) | Unit test: anonymous /admin with Supabase configured → 404; /admin 404s at runtime today; layer 2/3 exercised in Phase 3 |
| H: users can never change their own role | PASS | No role mutation anywhere in user-facing code (grep-verified: role writes only in create-admin.ts) |
| H: RLS on every table, anon key cannot read/write | PASS (local PG), NOT RUN (Supabase) | All 21 app tables RLS-enabled locally, verified via pg_tables; rls.sql ready for Supabase SQL editor |
| H: service role key server-only, never NEXT_PUBLIC_, lint guard | PASS | `server-only` import + ESLint `no-restricted-imports` on `**/lib/supabase/admin` (lint passes with the rule active) |
| M: .env.example with every variable commented | PASS | 14 variables, each with a comment |
| M: startup check fails fast with clear message | PASS | Observed: build failed with the clear message before the NEXT_PHASE guard; runtime `requireDatabaseUrl()` raises `Missing required environment variable(s): …` |
| L: Zod on auth inputs, both sides | PASS | Shared schemas; 33 unit tests green |
| Typecheck / lint / build / tests | PASS | tsc clean; eslint 0/0; build 47 pages; 33/33 tests |

## 3. Commands run and real output summary

- Provisioned local PostgreSQL 19 (embedded binaries; `initdb` + `pg_ctl start` on :5433) after the Node wrapper hung — binaries driven directly.
- `bunx prisma validate` → first run failed (stray `Product.orderItems` relation), fixed → "The schema at prisma/schema.prisma is valid 🚀".
- `bunx prisma migrate dev --name init` → migration applied (first run failed: Prisma CLI reads `.env` not `.env.local`; created `.env`).
- `bun run db:seed` → 9 collections, 27 products, 12 pages, 1 post, 5 settings (first run failed: sandbox's global SQLite `DATABASE_URL` shadowed `.env`; explicit env prefix used).
- `scripts/verify-seed.ts` → all counts match the sample data (47 variants, 5 out-of-stock — my two "expect" guesses in the script were miscounted by me, the data itself is exactly the sample set).
- `bun run test` → first run 1 failure (`slugify("!!!")` returned `""`), fixed the fallback → 33/33.
- `bun run build` → first run failed with the env fail-fast error during page-data collection (the check working as designed); added the documented `NEXT_PHASE` build-phase guard → 47 pages.
- Runtime (prod server, local DB, no Supabase): `/ /login /signup /forgot-password /reset-password` 200; `/admin` 404; `/auth/callback` 307 (no code → login). Browser check of `/login`: all form fields + Google button hydrated and interactive.
- create-admin E2E on the real DB: role CUSTOMER→ADMIN, audit entry written, second run "already an ADMIN".
- RLS applied to local PG: `RLS enabled on all: YES` (21 app tables).
- `bun run verify:env` → honest FAILs for the 4 Supabase variables not present in this sandbox, exit code 1 (deploy gate works).

## 4. Known issues and assumptions

1. Live Supabase flows (signup, login, Google OAuth, password reset emails, session refresh against a real project) are implemented per the official pattern but could not be exercised without a Supabase project — honestly reported NOT RUN. The owner runs `bun run verify:env` + a manual signup after adding credentials.
2. Local verification used PostgreSQL 19; production (Supabase) runs 15–17. The migration SQL uses no version-specific features.
3. The sandbox's global `DATABASE_URL` (SQLite) shadows `.env` in this environment; local scripts run with an explicit env prefix. Not an issue on Vercel/owner machines.
4. On Supabase, apply `supabase/rls.sql` once in the SQL editor (documented in README Phase 8); its storage-bucket statements cannot run on non-Supabase databases.
5. The bootstrap Profile for `owner@sutaryarugs.in` (role ADMIN) exists in the local database only; production gets its own after the owner signs up and runs create-admin.

## 5. How to run locally

```bash
bun install
cp .env.example .env.local   # fill values (Supabase creds needed for auth flows)
bun run db:deploy            # apply migrations
bun run db:seed              # sample catalogue + pages + settings
bun run verify:env           # check variables
bun run create-admin         # after the owner signs up at /signup
```

## 6. Next phase

Phase 3 — admin panel foundation (guarded layout, sidebar, topbar) and catalogue
management: products (tabbed form, variants, images via Supabase Storage
upload route), collections, with audit logging and immediate storefront
revalidation.
