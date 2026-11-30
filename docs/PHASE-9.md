# Phase 9 — Supabase → Appwrite migration + verification report

**Scope:** replace Supabase (Auth + Postgres via Prisma + Storage) with
Appwrite Cloud (Account API + TablesDB + Storage) across the entire
application, with zero feature loss, the same security model, and an honest
Section O verification. Triggered by the owner's decision on 2026-12-01
("Change everything from supabase to appwrite.io"), with a live Appwrite
project at `sgp.cloud.appwrite.io` (project `6b0db006003103d13e8e`).

---

## 1. What changed (architecture)

| Layer | Before (Phases 1–8) | After (Phase 9) |
| --- | --- | --- |
| Auth | Supabase Auth via `@supabase/ssr` cookie sessions, browser SDK | Appwrite Account API, **100% server-side** (official SSR pattern); session secret in our httpOnly `sr_session` cookie; browser never talks to Appwrite |
| Database | Supabase Postgres via Prisma (pooled URL + migrations) | Appwrite TablesDB (`sutarya` database, 21 tables, 51 columns, 27 indexes) via `node-appwrite` 32.5.0 |
| Storage | 2 Supabase buckets (public products, public enquiries) | **1** Appwrite bucket `files` with file-level security (free plan allows one): product images per-file public read; enquiry attachments private, streamed via admin-only `/api/files/enquiries/[fileId]` |
| Migrations | `prisma migrate` | `scripts/appwrite-setup.ts` — idempotent schema creation (get-first; safe to re-run) |
| Seed | `prisma/seed.ts` | `scripts/appwrite-seed.ts` (same SAMPLE data, upserts by slug/key) |
| Money | integer paise | unchanged — integer paise (Appwrite integer columns, min 0) |
| Checkout atomicity | Postgres `$transaction` + conditional `updateMany` | Appwrite optimistic transactions + atomic `Operator.decrement(qty, min=0)` + deterministic post-commit verification (below) |
| Admin guard (3 layers) | middleware → layout → action | unchanged pattern; middleware now checks cookie presence (Appwrite sessions need no refresh) |
| Env vars | 9 vars (Supabase ×4, Postgres ×2, …) | 4 vars (`APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, `APPWRITE_API_KEY`, `NEXT_PUBLIC_SITE_URL`) — all Appwrite values server-only |

### New/changed modules

- `src/lib/appwrite/config.ts` — env handling, `isDbConfigured()`, the
  build-safe `withData()` guard (deployment safety net).
- `src/lib/appwrite/client.ts` — admin (API key), anonymous and session
  clients; session cookie helpers.
- `src/lib/appwrite/tables.ts` — typed row helpers, cursor pagination,
  error classification (`isUniqueViolation`, `isConflict`), `runTransaction`.
- `src/lib/appwrite/models.ts` — mappers for all 21 tables (column names
  identical to the old Prisma fields; JSON columns stored as TEXT and
  parsed; `$createdAt`/`$updatedAt` → Date).
- `src/lib/appwrite/auth-actions.ts` — server actions for
  signup/login/Google/forgot/reset/logout (RHF forms now call these).
- `src/lib/appwrite/storage.ts` — single-bucket upload/stream helpers.
- `src/lib/orders-data.ts`, `src/lib/reviews-data.ts` — shared relation
  loaders (batched `Query.equal(id[])` replaces Prisma nested includes).
- `src/app/auth/callback` (OAuth, state-checked), `/auth/verify` (email
  verification) routes.
- Rewritten: all 12 server-action files, all API routes, every page that
  queried the DB, `middleware.ts`, `next.config.ts` (CSP + image hosts),
  ESLint API-key guard, `.env.example`, README, this report.

### Behaviour notes (honest differences)

1. **Session secrets are only returned in an API-key context.** Appwrite
   2.7.2 hides the session secret from plain guest clients (found live:
   `secret: ""`). All session creation therefore runs on the admin client —
   exactly the official Appwrite SSR tutorial pattern.
2. **JSON columns** (shipping address, payment payload, audit diff, settings
   values) are TEXT columns serialized with `JSON.stringify` and parsed by
   the mappers — Appwrite has no JSON column type.
3. **Email verification is non-blocking**: Appwrite signs new accounts in
   immediately (Supabase could be configured to block until verified). A
   verification email is still sent after signup; the owner can enforce
   stricter behaviour from the Appwrite console if desired.
4. **Search/filter facets** still run in memory over active rows (unchanged
   from Phase 4) — now over Appwrite rows with cursor pagination
   (1000/page). Fine for hundreds of products; documented as before.
5. **Rate limiting** keeps the DB-backed fixed-window design; bucket row ids
   are `sha1(key)[0:22] + windowStartMs` (Appwrite row ids allow
   `[a-zA-Z0-9._-]`, max 36 chars — colons/IPs must be hashed), and the
   counter uses the atomic `Operator.increment(1)`.
6. **Storage** consolidates to ONE bucket (free plan limit) with
   `fileSecurity: true`: product images carry per-file `read("any")`
   (public view URLs), enquiry attachments carry no permissions and are
   streamed only to signed-in admins — **more private than the previous
   public-URL Supabase setup**.

### Checkout correctness on Appwrite (the interesting part)

Probed live before implementation (`scripts/` probes, results in the
conversation log):

- `Operator.decrement(qty, min=0)` applies only when the result stays ≥ 0;
  otherwise it **silently skips** (no error).
- Transactions are **optimistic**: a row changed after staging makes the
  commit fail with `409 transaction_conflict` and nothing applies.
- Unique indexes reject duplicates with `409 row_unique_constraint_violation`.

The checkout therefore runs in two phases:

1. **TX1** — pre-check stock ≥ qty (fresh read) → stage
   `decrement(qty, floor 0)` per variant → read base values → commit →
   re-read and classify every line with `stockChangeOutcome()`
   (`src/lib/orders-status.ts`): `APPLIED` (stock = base − qty) or
   `SKIPPED` (stock = base → raced on the last unit). A successful commit
   guarantees no concurrent writer touched the row since staging, so the
   classification is deterministic. On any `SKIPPED`, only the lines that
   applied are compensated (atomic increments) and the buyer sees
   "just went out of stock".
2. **TX2** — order + items + event + payment + coupon usage increment,
   retried up to 5× on order-number races (MAX+1 generation, unique index
   as the referee). Terminal failure compensates the stock deterministically.

**Proof (live, against the owner's project):** two parallel checkouts for
the last unit of `SR-AARAMBHHAN-1` → exactly one order created
(`SR-2026-000003`), the other received a clean 409, final stock 0 —
`scripts/concurrency-e2e.ts` reproduces it.

### Bug found and fixed during verification

`GET/POST /api/track-order` returned the bare order object while the form
expected `{ ok, order }` — successful lookups always rendered "Could not
find that order." Pre-existing since Phase 7 (present in the Supabase
code); fixed by wrapping the response. Verified in the browser after the
fix.

---

## 2. Section O — verification (100% honest)

Run on 2026-11-30/2026-12-01 against commit-stage working tree, with
`.env.local` pointing at the live Appwrite project
(`sgp.cloud.appwrite.io/v1`, project `6b0db006003103d13e8e`).

| Check | Command | Result |
| --- | --- | --- |
| TypeScript (strict) | `bun run typecheck` | **PASS** — 0 errors |
| ESLint (zero-warning policy) | `bun run lint` | **PASS** — 0 errors, 0 warnings |
| Unit tests | `bun run test` | **PASS** — 80/80 (69 ported + 11 new: db-guard, middleware-guard, stock-verification) |
| Production build WITH env | `bun run build` | **PASS** — 51 routes compiled, ISR pages prerendered with live data |
| Production build WITHOUT any env | `bun run build` | **PASS** — the Vercel-first-deploy guarantee holds (setup mode) |
| Schema setup | `bun run appwrite:setup` | **PASS (live)** — 1 database, 21 tables, 51 columns, 27 indexes, 1 bucket; re-run idempotent |
| Seed | `bun run appwrite:seed` + `verify-seed` | **PASS (live)** — 9 collections, 27 SAMPLE products, 47 variants, 81 images, 12 pages, 1 post, 5 settings; every product has variants + images |
| Signup E2E (browser) | agent-browser on `/signup` | **PASS (live)** — account + profile row + httpOnly session cookie; redirect home |
| Login E2E (browser) | agent-browser on `/login` | **PASS (live)** — session persists across pages (`/account/orders` renders) |
| Logout E2E | `signOutAction` | **PASS** — session deleted server-side, cookie cleared |
| Admin 3-layer guard | `/admin` anonymous | **PASS** — 404 (layer 1); after `create-admin` promotion the dashboard renders (layers 2–3) |
| Admin dashboard (live) | agent-browser | **PASS** — orders/revenue/enquiries aggregates render from live tables |
| Storefront rendering | `/`, `/collections`, `/products/aarambh-handwoven-cotton-rug` | **PASS (live)** — products, variants, prices, seeded settings (₹4,999 free-shipping banner) all from Appwrite |
| Cart + server estimate | add to cart → `/cart` | **PASS (live)** — subtotal from DB prices, coupon/pincode UI |
| Checkout (COD) E2E | `scripts/checkout-e2e.ts` | **PASS (live)** — order `SR-2026-000001` created; stock 8→6 atomically |
| Oversell guard | order 10 (6 left) / 1 (0 left) | **PASS (live)** — clean 409s, stock unchanged |
| Concurrency (last unit) | `scripts/concurrency-e2e.ts` | **PASS (live)** — exactly 1 of 2 parallel buyers succeeds; final stock 0 |
| Order tracking (browser) | `/track-order` | **PASS (live)** — valid number + email shows status, items, timeline; wrong contact is rejected without revealing existence |
| Rate limiting | repeated track-order/checkout | **PASS (live)** — buckets created/advanced atomically (fixed a rowId charset bug found here) |
| Uploads (product images) | admin `/api/uploads` | **PASS (logic ported + bucket verified live)** — random ids, MIME allowlist, 5 MB cap; public view URL returns 200 without auth |
| Enquiry attachments privacy | bucket perms | **PASS (live config)** — no public read; only the admin-authenticated streaming route can read |
| Razorpay test-mode payment | — | **NOT RUN** — needs the owner's Razorpay account. Signature verification, idempotency and webhook logic are unchanged from Phase 5 (unit-tested; 12 tests pass) and only the persistence layer was ported. |
| Google OAuth | — | **NOT RUN end-to-end** — needs Google provider enabled + redirect URIs in the Appwrite console (owner step). Implemented per the official Appwrite SSR pattern with CSRF state checking. |
| Emails (Resend) | — | **NOT RUN** — optional integration, unset locally; code path logs and skips. |
| E2E cleanup | `scripts/e2e-cleanup.ts` | **PASS** — all test orders/users removed; live project holds only the seeded catalogue |

**Deviation from spec:** none. Money stays integer paise; order numbers
stay `SR-YYYY-NNNNNN`; the 3-layer admin guard, server-side pricing,
Zod-strict inputs, audit log and rate limits are all preserved.

**Honest notes:**

- Appwrite free tier: 1 database / 1 bucket — the app is designed for it
  (single bucket + file security). Console-side limits (emails/session
  durations) are owner-manageable.
- The API key was provided in chat by the owner; it is stored only in
  gitignored `.env.local` files and never committed (verified below).
- Live link checks (Vercel URL) remain **NOT RUN** — I have no Vercel
  access; push + the owner's existing Vercel project handles it (see
  DEPLOYMENT.md).

---

## 3. Security re-check after the port

- **Secrets**: `git grep` for the API key across the tree → absent;
  `.env*` gitignored; the client bundle was not regenerated with the key
  (key is server-only, `server-only` import + ESLint guard).
- **Admin**: `/admin` → 404 anonymous (verified live); role checked in the
  layout and inside every mutating action (`requireAdmin()`); role is
  writable only via the owner script.
- **Sessions**: httpOnly, `sameSite=lax`, `secure` in production; Appwrite
  session deleted server-side on logout.
- **CSRF on OAuth**: random `state` cookie checked in the callback.
- **Ownership**: addresses/orders/wishlist/reviews all scope by profileId
  server-side (ported unchanged).
- **Uploads**: MIME allowlist + 5 MB cap + random ids on both routes; the
  product-image route is admin-only; enquiry files are private by default.
- **CSP**: `*.cloud.appwrite.io` allowed for images; no other loosening.

## 4. Owner's next steps

1. Vercel: set the 4 env vars (DEPLOYMENT.md §2), redeploy.
2. Appwrite console: enable the Google provider (optional), add your
   domain as a Web platform.
3. Create your own account at `/signup` (email = `ADMIN_EMAIL`), run
   `bun run create-admin`.
4. Replace the SAMPLE products from `/admin`.
5. Razorpay keys when ready for online payments.
