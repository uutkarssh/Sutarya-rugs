# Sutarya Rugs

Production e-commerce storefront + admin panel for **Sutarya Rugs** — handwoven
rugs, kilims, jute weaves and handicrafts from Bhadohi, Uttar Pradesh, India.

**Status: all 8 phases complete + Phase 9 (Supabase → Appwrite migration) +
Phase 10 (Razorpay → FamGateway UPI migration, full policy content, founder
& contact updates) verified.** Every phase has an honest verification report
in [`docs/PHASE-0.md`](docs) → [`docs/PHASE-9.md`](docs). All seeded products
are clearly marked SAMPLE data to be replaced from the admin panel.

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router) + TypeScript (strict) |
| Styling | Tailwind CSS 4 + shadcn/ui primitives, warm token system (#EFEDE8 / #141414 / terracotta) |
| Auth | Appwrite Account API — 100% server-side SSR sessions (httpOnly cookie), email+password, Google, reset |
| Database | Appwrite TablesDB (21 tables) via `node-appwrite`; schema created by `scripts/appwrite-setup.ts` |
| Storage | Appwrite Storage — one `files` bucket with file-level security (product images public, enquiry attachments private) |
| Payments | FamGateway (UPI via hosted QR/intent page, UTR-verified) + Cash on Delivery with rules |
| Validation | Zod on every input, client + server; React Hook Form on the storefront |
| Email | Resend (optional, behind env flag) via a single `notifyOrder()` |
| Tests | Vitest (80 unit tests: pricing, coupons, stock, transitions, signatures, validation, Appwrite guards) |
| Hosting | Vercel free tier |

Package manager: **bun**.

---

## 1. One-time setup (15 minutes)

### 1.1 Appwrite project

The store runs on [Appwrite Cloud](https://appwrite.io) (current project:
Singapore region `sgp.cloud.appwrite.io`).

1. Create a project (or use the existing one). Note the **endpoint** and
   **project id**.
2. **Overview → Integrations → API keys**: create a `standard` key with
   scopes `databases.*`, `users.read`, `storage.*` → `APPWRITE_API_KEY`
   (server-only secret — never `NEXT_PUBLIC_`).
3. **Auth → Providers**: enable Email/Password; add Google if wanted.
4. **Platforms → Web App**: add your domain (and `localhost` for dev).

### 1.2 FamGateway (online UPI payments)

The store collects online payments by **UPI** through
[FamGateway](https://famgateway.in) (non-custodial: money lands directly in
the store's registered UPI account).

1. Create an account at [famgateway.in](https://famgateway.in) and connect
   your payment gateway in **Dashboard → Integrations** (FamPay Gmail IMAP
   or Paytm for Business).
2. **Dashboard → API Keys** → copy the key → `FAMGATEWAY_API_KEY`
   (server-only secret).
3. Recommended backup: **Dashboard → Webhooks** → add
   `https://YOUR-DOMAIN/api/webhooks/famgateway` (every order also passes
   its webhook URL when the session is created, so this is redundancy).

No public key is needed — sessions are created and verified entirely
server-side; the browser only ever sees the hosted payment page URL.

### 1.3 Local install

```bash
git clone https://github.com/uutkarssh/Sutarya-rugs && cd Sutarya-rugs
bun install
cp .env.example .env.local       # then fill in the values
bun run appwrite:setup           # database + 21 tables + indexes + bucket (idempotent)
bun run appwrite:seed            # 9 collections + SAMPLE products + pages + settings
bun run verify:env               # check every variable
bun run dev                      # http://localhost:3000
```

### 1.4 First admin

1. Sign up at `/signup` with the email you chose for `ADMIN_EMAIL`
2. Run `bun run create-admin` — promotes that profile to ADMIN.
3. Sign in at `/login` and open `/admin`.

Roles can only be changed through this script or directly in the Appwrite
console — never by the app.

---

## 2. Deploy to Vercel

The build is **backend-independent**: `next build` succeeds even before any
environment variable is set (ISR pages fall back to empty states and a
"Setup mode" notice; see `src/lib/appwrite/config.ts` → `withData`). The
store goes fully live only after the env vars below are configured. Full
step-by-step guide: **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

1. Push this repository to GitHub (it already is).
2. [vercel.com](https://vercel.com) → **Add New Project** → import
   `uutkarssh/Sutarya-rugs`. Framework preset: Next.js; default commands
   (`bun install`, `bun run build`).
3. **Environment Variables** — add (Production + Preview):
   - `NEXT_PUBLIC_SITE_URL=https://your-domain`
   - `APPWRITE_ENDPOINT=https://sgp.cloud.appwrite.io/v1`
   - `APPWRITE_PROJECT_ID=…`, `APPWRITE_API_KEY=…`
   - `FAMGATEWAY_API_KEY=fam_…` (UPI payments), `ADMIN_EMAIL=…`.
4. Deploy. Redeploy after setting variables so `NEXT_PUBLIC_*` values are
   inlined.
5. Run `bun run appwrite:setup && bun run appwrite:seed` once if you want
   the sample catalogue (otherwise create products in admin).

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
  with Appwrite atomic operators inside optimistic transactions — two buyers
  of the last unit cannot both succeed (**verified live** by
  `scripts/concurrency-e2e.ts`: exactly one parallel checkout wins).
- **FamGateway (UPI)**: sessions are created server-side with our computed
  amount; payments are confirmed only by the gateway's server-to-server
  verification or the HMAC-SHA256-signed webhook, always with an exact
  amount match against the order total; processing is idempotent; a closed
  browser tab never loses a paid order. Refunds are issued manually from
  the store's own UPI app (non-custodial gateway) per the published policy.
- **All data access is server-side.** The browser never receives the
  Appwrite API key or endpoint credentials; the API key lives only in
  server-only modules (guarded by `server-only` + an ESLint rule).
- **Zod `.strict()` on every server action/route** — unknown fields rejected.
- **Rate limiting** (DB-backed fixed window on Appwrite, atomic increments):
  checkout 10/min/IP, track-order + contact/enquiry 5/min/IP, login/signup
  5/min/IP, password reset 3/min/IP, uploads 5/min/IP.
- **Uploads**: JPEG/PNG/WebP only, 5 MB max, randomised file ids; product
  images per-file public, enquiry attachments private (streamed only to
  signed-in admins via `/api/files/enquiries/[fileId]`).
- **Markdown** renders through react-markdown with raw HTML disabled.
- **Security headers**: CSP (Appwrite + FamGateway hosts), `X-Frame-Options:
  DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS.
- **Order numbers are not secrets**: order pages require the checkout cookie
  or account ownership; public tracking needs the number **plus** the email
  or phone on file.
- Secrets are never committed; `.env*` is gitignored; the client bundle was
  scanned for the API key (absent).

Full verification evidence per phase: [`docs/PHASE-0.md`](docs/PHASE-0.md) →
[`docs/PHASE-9.md`](docs/PHASE-9.md).

## 5. Useful commands

```bash
bun run dev              # develop
bun run build            # production build (works with zero env vars)
bun run start            # run the production build
bun run typecheck        # tsc --noEmit
bun run lint             # eslint (zero-warning policy)
bun run test             # 80 unit tests
bun run appwrite:setup   # create/repair the Appwrite schema (idempotent)
bun run appwrite:migrate-famgateway  # one-time Razorpay→FamGateway schema migration
bun run appwrite:seed    # seed sample catalogue + pages + settings
bun run create-admin     # promote ADMIN_EMAIL to admin after signup
bun run verify:env       # PASS/WARN/FAIL for every env variable
```

Verification helpers (run with the Appwrite env vars set, dev server on
port 3000 for the E2E ones):

```bash
npx tsx scripts/verify-seed.ts          # row counts + spot checks
npx tsx scripts/checkout-e2e.ts <sku> <qty>   # live COD checkout + stock check
npx tsx scripts/concurrency-e2e.ts <sku>      # two buyers, one last unit
npx tsx scripts/e2e-cleanup.ts          # remove artifacts left by the above
```

## 6. Known limitations (honest list)

1. Live UPI payments depend on the owner's FamGateway account staying
   connected (gateway active + API key valid — both verified live during
   Phase 10). Google OAuth needs the owner's Google credentials.
2. Catalogue filtering and admin order/customer filters run in memory over
   active rows — perfect for hundreds of products/orders; a catalogue of
   tens of thousands should push facets into indexed queries.
3. COD is offered to all valid Indian pincodes at launch (manual
   fulfilment); a serviceability list can be plugged into `isCodEligible`.
4. Appwrite free tier allows one database and one bucket — the app is built
   for exactly that (single `files` bucket with file-level security).
5. Appwrite session secrets are only returned in an API-key context, so all
   session creation runs on the server with the admin client (the official
   SSR pattern) — the browser only ever holds our httpOnly cookie.
6. UPI payment sessions expire after a short window (shown on the gateway's
   payment page); unpaid orders keep a “Try paying again” button on the
   order page that mints a fresh session. Cards/netbanking are not offered
   (UPI + COD only).
