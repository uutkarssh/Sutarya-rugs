# Sutarya Rugs — Deployment Guide (Vercel + Supabase + Razorpay)

This guide takes the repository from a GitHub push to a working production
store, and explains exactly what works at each stage. It exists because the
first deployment attempt failed: the build used to require a live database
during `next build` (Vercel builds run before environment variables may be
configured). That is fixed — see "Why the first deploy failed" at the bottom.

---

## 0. What you need

| Account | Free tier | Used for |
| --- | --- | --- |
| GitHub | yes | Source code (this repo) |
| Vercel | yes (Hobby) | Hosting, CI, previews |
| Supabase | yes (2 projects max) | Auth, Postgres database, image storage |
| Razorpay | yes | Online payments (test + live keys) |
| Resend | optional | Order confirmation emails (skipped if unset) |

---

## 1. Deploy the code (works immediately, no env vars needed)

1. Vercel → **Add New… → Project** → import `uutkarssh/Sutarya-rugs`.
2. Framework preset: **Next.js** (auto-detected). Leave install/build/output
   commands at their defaults:
   - Install: `bun install` (detected from `bun.lock`)
   - Build: `bun run build` → runs `prisma generate && next build`
   - Output: `.next` (default)
3. Do **not** add any environment variables yet — click **Deploy**.

The build succeeds with zero configuration. The site comes up in
**setup mode**:

- The storefront renders with the header, footer, hero and static content.
- A yellow **"Setup mode"** banner explains that the catalogue is empty
  because the database is not connected.
- Product/collection/blog pages show honest empty states.
- Cart/checkout APIs answer `503` with a clear JSON message.
- `/admin/*` answers 404 (the 3-layer admin guard treats anonymous visitors
  as 404 — by design).

This mode exists so that a deployment never crashes: every feature that
needs the database degrades visibly and honestly, and lights up as soon as
the environment variables below are set.

## 2. Create the Supabase project

1. supabase.com → **New project** (choose a region close to Indian buyers,
   e.g. Mumbai `ap-south-1` or Singapore `ap-southeast-1`).
2. Note from **Project Settings → API**:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` public key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (server-only secret)
3. From **Project Settings → Database → Connection string**:
   - **Transaction pooler** (port 6543) → `DATABASE_URL`
     (keep `?pgbouncer=true&connection_limit=1&sslmode=require`)
   - **Direct** (port 5432) → `DIRECT_URL` (used only by migrations/seed)
4. **Authentication → Providers**: keep Email enabled; add Google if wanted
   (client ID/secret from Google Cloud Console).
5. Apply the schema and seed data (from your machine, with `DIRECT_URL`
   pointing at Supabase):
   ```bash
   bun install
   bun run db:deploy        # applies prisma/migrations to Supabase
   bun run db:seed          # optional: sample catalogue (clearly SAMPLE-marked)
   ```
6. Enable Row Level Security notes: the migration already enables RLS with
   "no public write" policies on every table; the app writes through the
   server (Prisma, service role / direct connection), never from the browser.
7. Storage: create a **public** bucket named `products` for admin image
   uploads (admin panel → upload route writes there).

## 3. Create the admin account

1. On the deployed site, sign up normally at `/signup` with the owner email.
2. Locally run the promoter script (uses `DIRECT_URL`):
   ```bash
   ADMIN_EMAIL=owner@example.com bun run create-admin
   ```
3. Sign in at `/login` → open `/admin`.

## 4. Razorpay

1. dashboard.razorpay.com → **Settings → API Keys** → generate test keys:
   - Key ID → `RAZORPAY_KEY_ID` **and** `NEXT_PUBLIC_RAZORPAY_KEY_ID`
   - Key secret → `RAZORPAY_KEY_SECRET`
2. **Settings → Webhooks** → add webhook:
   - URL: `https://your-domain/api/webhooks/razorpay`
   - Events: `payment.captured`, `payment.failed`
   - Secret → `RAZORPAY_WEBHOOK_SECRET`
3. Payments are never marked paid until the Razorpay **signature is
   verified** server-side (checkout verify route + webhook, whichever lands
   first; both are idempotent).

## 5. Set the environment variables on Vercel

Project → **Settings → Environment Variables** — add for **Production** and
**Preview** (from `.env.example`):

| Variable | Where it comes from |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Your final domain, e.g. `https://sutaryarugs.in` |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API (secret) |
| `DATABASE_URL` | Supabase transaction pooler URL (runtime queries) |
| `DIRECT_URL` | Supabase direct URL (migrations/seed only — not required on Vercel) |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Razorpay dashboard |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Same Key ID (public, used by checkout) |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook settings |
| `ADMIN_EMAIL` | Owner email used with `create-admin` |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Optional — order emails; skipped if unset |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Fallback WhatsApp number (admin setting overrides) |

Then **Deployments → … → Redeploy** so `NEXT_PUBLIC_*` values are inlined
into the client bundle (they are baked at build time).

## 6. Custom domain

Vercel → Settings → Domains → add `sutaryarugs.in` (or any domain) and
follow the DNS instructions. Afterwards:

- update `NEXT_PUBLIC_SITE_URL` to the final domain and redeploy;
- add the domain to Supabase → Auth → URL Configuration (redirect URLs);
- update the Razorpay webhook URL if you deployed with a temporary domain.

## 7. Post-deploy checklist

- [ ] Storefront shows the seeded catalogue (or your own products)
- [ ] Signup → login → account area works (Supabase Auth)
- [ ] `/admin` reachable for the owner, **404 for everyone else**
- [ ] Add-to-cart → cart totals (server-computed) → checkout works
- [ ] Razorpay test payment reaches `PAID` and stock decrements
- [ ] COD order path works and respects the COD maximum
- [ ] Order confirmation email arrives (if Resend configured)
- [ ] `https://your-domain/sitemap.xml` and `/robots.txt` respond

---

## Why the first deploy failed (and the fix)

**Symptom (Vercel build log):**

```
error: Environment variable not found: DATABASE_URL.
  --> schema.prisma:15
Error: Failed to collect page data for /products/[slug]
```

**Cause:** `next build` prerenders ISR pages (home, collections, blog,
product pages via `generateStaticParams`, sitemap). Each of those queried
the database at build time. On Vercel — where the build runs before the
owner has configured `DATABASE_URL` — Prisma threw during page-data
collection and the build failed.

**Fix (already in this repo):**

1. `src/lib/db.ts` now exposes `withDb(label, fallback, query)`:
   - no `DATABASE_URL` → the read path serves its fallback (setup mode)
     instead of crashing;
   - a failure **during build** (database unreachable) → fallback, so a
     deployment is never blocked;
   - a failure **at runtime** → the error is re-thrown (real errors are
     never masked).
2. Every build-time query (catalogue, collections, product detail, search,
   blog, content pages, sitemap, settings, product reviews) goes through
   `withDb`.
3. The Prisma client is constructed lazily, so importing the db module can
   never crash at import time.
4. `bun run build` now runs `prisma generate && next build` so the Prisma
   client is always generated even if the platform skips postinstall
   scripts.
5. `src/lib/site.ts` falls back to the Vercel-provided domain when
   `NEXT_PUBLIC_SITE_URL` is unset, keeping canonical URLs and the sitemap
   correct on preview deployments.

**Security unchanged:** prices are still computed exclusively server-side,
admin routes keep the 3-layer guard (middleware 404 → layout check →
per-action check), and Razorpay signatures are still verified before
anything is marked paid. Setup mode only affects read paths and never fakes
data — empty means empty, with a visible explanation.
