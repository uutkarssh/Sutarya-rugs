# Sutarya Rugs

Production e-commerce storefront + admin panel for **Sutarya Rugs** — handwoven
rugs, kilims, jute weaves and handicrafts from Bhadohi, Uttar Pradesh, India.

**Status: all 8 phases complete.** Every phase has an honest verification report
in [`docs/PHASE-N.md`](docs). All seeded products are clearly marked SAMPLE data
to be replaced from the admin panel.

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router) + TypeScript (strict) |
| Styling | Tailwind CSS 4 + shadcn/ui primitives, warm token system (#EFEDE8 / #141414 / terracotta) |
| Auth | Supabase Authentication via `@supabase/ssr` (cookie sessions) — email+password, Google, reset |
| Database | Supabase Postgres through Prisma (pooled `DATABASE_URL` + `DIRECT_URL` for migrations) |
| Storage | Supabase Storage (`products`, `enquiries` buckets; admin-validated uploads) |
| Payments | Razorpay (UPI/cards/netbanking) + Cash on Delivery with rules |
| Validation | Zod on every input, client + server; React Hook Form on the storefront |
| Email | Resend (optional, behind env flag) via a single `notifyOrder()` |
| Tests | Vitest (69 unit tests: pricing, coupons, stock, transitions, signatures, validation) |
| Hosting | Vercel free tier |

Package manager: **bun**.

---

## 1. One-time setup (15 minutes)

### 1.1 Supabase project

1. Create a project at [supabase.com](https://supabase.com) (free tier works).
2. **Settings → API**: copy the Project URL, anon public key and service_role
   key.
3. **Settings → Database → Connection string**: copy BOTH
   - *Transaction pooler* (port 6543) → `DATABASE_URL` (add `?pgbouncer=true&connection_limit=1&sslmode=require`)
   - *Session/ direct* (port 5432) → `DIRECT_URL`
4. **Authentication → Providers**: enable Email (turn **Confirm email** on)
   and Google (paste your Google OAuth client id/secret; add
   `https://YOUR-DOMAIN/auth/callback` as the redirect URL).
5. **Authentication → URL configuration**: set Site URL to your domain and add
   `https://YOUR-DOMAIN/auth/callback` to redirect URLs.
6. **SQL Editor**: paste and run [`supabase/rls.sql`](supabase/rls.sql) — it
   enables Row Level Security on every table (deny-by-default for the anon
   key) and creates the two storage buckets.

> Free-tier note: Supabase projects pause after ~1 week of inactivity and the
> built-in email sender is rate-limited. Before real traffic, configure custom
> SMTP (Authentication → Emails) and consider the paid tier.

### 1.2 Razorpay (online payments)

1. Create an account at [razorpay.com](https://razorpay.com), switch to
   **Test mode** for development.
2. **Settings → API Keys**: generate keys → `RAZORPAY_KEY_ID`,
   `RAZORPAY_KEY_SECRET`, public copy → `NEXT_PUBLIC_RAZORPAY_KEY_ID`.
3. **Settings → Webhooks**: add `https://YOUR-DOMAIN/api/webhooks/razorpay`,
   events `payment.captured`, `payment.failed` (also add
   `payment.authorized` if you use auth-and-capture), secret →
   `RAZORPAY_WEBHOOK_SECRET`.

### 1.3 Local install

```bash
git clone https://github.com/uutkarssh/Sutarya-rugs && cd Sutarya-rugs
bun install
cp .env.example .env          # then fill in the values
bun run db:deploy             # apply migrations
bun run db:seed               # 9 collections + SAMPLE products + pages + settings
bun run verify:env            # check every variable
bun run dev                   # http://localhost:3000
```

### 1.4 First admin

1. Sign up at `/signup` with the email you chose for `ADMIN_EMAIL`
   (and verify the email).
2. Run `bun run create-admin` — promotes that profile to ADMIN.
3. Sign in at `/login` and open `/admin`.

Roles can only be changed through this script or directly in the database —
never by the app.

---

## 2. Deploy to Vercel

The build is **database-independent**: `next build` succeeds even before any
environment variable is set (ISR pages fall back to empty states and a
"Setup mode" notice; see `src/lib/db.ts` → `withDb`). The store goes fully
live only after the env vars below are configured. Full step-by-step guide
with screenshots-level detail: **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

1. Push this repository to GitHub (it already is).
2. [vercel.com](https://vercel.com) → **Add New Project** → import
   `uutkarssh/Sutarya-rugs`. Framework preset: Next.js. Build command and
   install command stay default (`bun run build` = `prisma generate && next build`).
3. **Environment Variables** — add every variable from `.env.example`
   (Production + Preview), with production URLs:
   - `NEXT_PUBLIC_SITE_URL=https://your-domain`
   - Google OAuth redirect URLs in Supabase must be updated to the Vercel
     domain, and `https://your-domain/api/webhooks/razorpay` in Razorpay.
4. Deploy. Redeploy after setting the variables so `NEXT_PUBLIC_*` values
   are inlined.
5. Run `bun run db:deploy && bun run db:seed` once against production if you
   want the sample catalogue to start with (otherwise create products in
   admin from scratch).

`NEXT_PUBLIC_*` variables are inlined at build time — set them **before** the
first deploy (changing them later requires a redeploy).

---

## 3. How the owner manages the store (no code needed)

| Task | Where |
| --- | --- |
| See orders, revenue, low stock | `/admin` dashboard |
| Fulfil an order | `/admin/orders` → order → set status (only legal moves offered), add courier + tracking |
| Money collected at the door (COD) | Order page → **Mark payment collected** |
| Print invoice / packing slip | Order page → Invoice / Packing slip buttons |
| Add or edit a product | `/admin/products` → New product / Edit — five tabs (Basics, Variants & Pricing, Images, Details, SEO); drag images to reorder, first/⭐ is shown on cards |
| Hide a product | Products table → Archive (or toggle Active). Products with orders are never hard-deleted |
| Duplicate a product | Products table → ⋯ → Duplicate |
| Organise collections | `/admin/collections` |
| Coupons | `/admin/coupons` — percent or flat, min order, cap, usage limit, date window |
| Custom orders & wholesale leads | `/admin/enquiries` — reply by email or WhatsApp |
| Approve reviews | `/admin/reviews` (only approved reviews appear on product pages; buyers review only after delivery) |
| Blog / policy pages | `/admin/blog`, `/admin/pages` — markdown with live preview |
| Announcement bar, WhatsApp number, shipping rates, COD, low-stock threshold | `/admin/settings` — changes appear on the storefront immediately |

**Sample data**: every seeded product says "Sample product — replace from
admin" in its description and carries a watermarked SAMPLE image. Replace
them whenever you like (deactivate them, or edit each into a real product).

---

## 4. Security model (summary)

- **Admin protection, 3 layers**: edge middleware (anonymous `/admin` → 404),
  `requireAdmin()` in the admin layout (role check → 404), and
  `requireAdmin()` inside **every** mutating server action and route handler.
  UI hiding is never the security boundary.
- **Prices are never trusted from the browser.** Checkout re-fetches variant
  prices from the database, computes totals server-side, and decrements stock
  with a conditional atomic update inside the order transaction — two buyers
  of the last unit cannot both succeed (verified by a real concurrency test).
- **Razorpay**: server-created orders; Checkout success is verified by
  HMAC-SHA256 signature server-side; the webhook is verified against the raw
  body with the webhook secret and is idempotent; a closed browser tab never
  loses a paid order.
- **RLS on every table** with deny-by-default policies; the service-role key
  lives only in `server-only` modules (plus an ESLint guard blocking client
  imports).
- **Zod `.strict()` on every server action/route** — unknown fields rejected.
- **Rate limiting** (DB-backed fixed window, works on serverless): checkout
  10/min/IP, track-order + contact/enquiry 5/min/IP, uploads 5/min/IP.
  Login/signup/reset are rate-limited by Supabase Auth itself.
- **Uploads**: JPEG/PNG/WebP only, 5 MB max, randomised filenames, dedicated
  buckets, admin-only write for product images.
- **Markdown** renders through react-markdown with raw HTML disabled — no
  `dangerouslySetInnerHTML` in any markdown path.
- **Security headers**: CSP (Razorpay + Supabase allowed), `X-Frame-Options:
  DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS.
- **Order numbers are not secrets**: order pages require the checkout cookie
  or account ownership; public tracking needs the number **plus** the email
  or phone on file.
- Secrets are never committed; `.env*` is gitignored; the client bundle was
  scanned for the service-role key (absent).

Full verification evidence per phase: [`docs/PHASE-0.md`](docs/PHASE-0.md) →
[`docs/PHASE-8.md`](docs/PHASE-8.md).

## 5. Useful commands

```bash
bun run dev          # develop
bun run build        # production build
bun run start        # run the production build
bun run typecheck    # tsc --noEmit
bun run lint         # eslint (zero-warning policy)
bun run test         # 69 unit tests
bun run db:deploy    # apply migrations
bun run db:seed      # seed sample catalogue + pages + settings
bun run create-admin # promote ADMIN_EMAIL to admin after signup
bun run verify:env   # PASS/WARN/FAIL for every env variable
```

## 6. Known limitations (honest list)

1. Live Supabase flows (signup/login/Google/reset emails, admin click-through)
   and real Razorpay payments were implemented per the official patterns and
   every signature/idempotency path was unit- or live-tested, but the final
   live test-mode pass requires the owner's Supabase + Razorpay accounts.
2. Catalogue filtering runs in memory over active products — perfect for
   hundreds of products; a catalogue of tens of thousands should push facets
   into SQL.
3. COD is offered to all valid Indian pincodes at launch (manual fulfilment);
   a serviceability list can be plugged into `isCodEligible`.
4. Lighthouse was measured on a shared build sandbox: mobile scores
   a11y 100 / seo 100 / best-practices 96 / performance 79–91 across runs
   (TBT 0 ms, CLS 0; variance is CPU contention). Re-run on the Vercel
   deployment for the official numbers.
