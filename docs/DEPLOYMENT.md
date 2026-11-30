# Sutarya Rugs — Deployment Guide (Vercel + Appwrite + FamGateway)

This guide takes the repository from a GitHub push to a working production
store, and explains exactly what works at each stage. It exists because the
first deployment attempt failed: the build used to require a live database
during `next build` (Vercel builds run before environment variables may be
configured). That is fixed — see "Why the first deploy failed" at the bottom.

> **Backend change (Phase 9):** Supabase was replaced by
> [Appwrite Cloud](https://appwrite.io) across the whole stack — auth,
> database and storage. See `docs/PHASE-9.md` for the full migration report.
>
> **Payments change (Phase 10):** Razorpay was replaced by
> [FamGateway](https://famgateway.in) — online payments are now UPI-only
> (QR / UPI intent on a hosted page, bank-UTR-verified, webhook with
> HMAC-SHA256 signatures).

---

## 0. What you need

| Account | Free tier | Used for |
| --- | --- | --- |
| GitHub | yes | Source code (this repo) |
| Vercel | yes (Hobby) | Hosting, CI, previews |
| Appwrite Cloud | yes (1 project, 1 database, 1 bucket) | Auth, TablesDB, file storage |
| FamGateway | yes (0% fees) | Online UPI payments |
| Resend | optional | Order confirmation emails (skipped if unset) |

---

## 1. Deploy the code (works immediately, no env vars needed)

1. Vercel → **Add New… → Project** → import `uutkarssh/Sutarya-rugs`.
2. Framework preset: **Next.js** (auto-detected). Leave install/build/output
   commands at their defaults:
   - Install: `bun install` (detected from `bun.lock`)
   - Build: `bun run build` → runs `next build`
   - Output: `.next` (default)
3. Do **not** add any environment variables yet — click **Deploy**.

The build succeeds with zero configuration. The site comes up in
**setup mode**:

- The storefront renders with the header, footer, hero and static content.
- A yellow **"Setup mode"** banner explains that the catalogue is empty
  because the Appwrite backend is not connected.
- Product/collection/blog pages show honest empty states.
- Cart/checkout APIs answer `503` with a clear JSON message.
- `/admin/*` answers 404 (the 3-layer admin guard treats anonymous visitors
  as 404 — by design).

This mode exists so that a deployment never crashes: every feature that
needs the backend degrades visibly and honestly, and lights up as soon as
the environment variables below are set.

## 2. Create the Appwrite project

The store already targets an Appwrite Cloud project (Singapore region).
If you are starting from scratch:

1. appwrite.io → **Create project** (any region; `sgp.cloud.appwrite.io`
   in the current setup). Note the **endpoint** and **project id**.
2. **Overview → Integrations → API keys → Create API key**:
   - Type: `standard`
   - Scopes: `databases.*` (tables read/write), `users.read`, `storage.*`
   - This becomes `APPWRITE_API_KEY` — a server-only secret.
3. **Auth → Providers**: enable **Email/Password**; add **Google** if
   wanted (paste your Google OAuth client id/secret).
4. **Platforms → Add platform → Web App**: add your production domain
   (e.g. `sutaryarugs.in`) and `localhost` for development.

Then set the four environment variables (Vercel → Settings → Environment
Variables, Production + Preview):

```
APPWRITE_ENDPOINT=https://sgp.cloud.appwrite.io/v1
APPWRITE_PROJECT_ID=<20–32 hex char project id>
APPWRITE_API_KEY=<standard_… key>
NEXT_PUBLIC_SITE_URL=https://your-domain
```

> These are server-only values — none of them is prefixed with
> `NEXT_PUBLIC_`, because every Appwrite call in this app runs on the
> server. The browser only ever talks to your Next.js app.

## 3. Create the database + sample catalogue (one command each)

Run from a machine with the env vars set (or use `bun run` scripts):

```bash
bun install
bun run appwrite:setup   # creates database "sutarya", 21 tables, indexes, storage bucket (idempotent)
bun run appwrite:seed    # 9 collections, 27 SAMPLE products, 12 pages, settings
bun run verify:env       # PASS/WARN/FAIL for every variable
```

Both scripts are **idempotent** — safe to re-run. `appwrite:setup` also
enables file-level security on the single `files` bucket (the Appwrite free
plan allows one bucket: product images get per-file public read, enquiry
attachments stay private and stream through the admin-only
`/api/files/enquiries/[fileId]` route).

Redeploy on Vercel after setting the variables so `NEXT_PUBLIC_*` values
are inlined.

## 4. FamGateway (online UPI payments)

1. famgateway.in → register → **Dashboard → Integrations**: connect your
   payment gateway (FamPay Gmail with IMAP enabled, or Paytm for Business
   with MID + UPI VPA). This is where customer money lands — the gateway
   is non-custodial.
2. **Dashboard → API Keys** → copy the key → set on Vercel:
   `FAMGATEWAY_API_KEY=fam_…` (server-only secret).
3. Recommended redundancy: **Dashboard → Webhooks** → add
   `https://YOUR-DOMAIN/api/webhooks/famgateway`. Every order already
   passes its own webhook URL at session creation, so the dashboard entry
   is a backup, but add it anyway.

How the flow works for the customer: checkout → hosted FamGateway page
(QR code + UPI intent buttons, live status) → after payment the customer is
redirected to their order page, and the order is confirmed by the signed
webhook and/or our server-to-server verification with an exact amount
match. No public key exists; nothing payment-related is exposed to the
browser.

Without `FAMGATEWAY_API_KEY` the store still works — checkout falls back to
Cash on Delivery only.

## 5. First admin

1. Sign up at `/signup` with the email you chose for `ADMIN_EMAIL`.
2. Run `bun run create-admin` — promotes that profile to ADMIN.
3. Sign in at `/login` and open `/admin`.

Roles can only be changed through this script or directly in the Appwrite
console — never by the app.

## 6. Optional: order emails (Resend)

Set `RESEND_API_KEY` + `RESEND_FROM_EMAIL` and order confirmations are
emailed; leave them unset and emails are skipped (logged only).

---

## Why the first deploy failed

The original build ran `prisma generate && next build` while Prisma's page
data collection tried to connect to a Postgres database that did not exist
yet. The fix was the **database-independent build**: every data read that
can happen at build time goes through the `withData()` guard
(`src/lib/appwrite/config.ts`), which serves fallbacks when the backend is
not configured and re-throws real errors at runtime. `next build` now
succeeds with **zero** environment variables — verified again after the
Appwrite migration (see `docs/PHASE-9.md`, Section O).
