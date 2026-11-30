# Phase 10 Report — Razorpay → FamGateway UPI Migration, Policy Content, Founder & Contact

**Scope (owner's instructions):**
1. Replace Razorpay with **FamGateway** (`https://famgateway.in`) — UPI-only online payments.
2. Make every footer page functional with complete, real policy content
   (structure modelled on comparable Indian handicraft stores; all text written
   for Sutarya Rugs — no verbatim copying).
3. Founder **Utkarsh Maurya** in the About/story pages.
4. Enquiry/contact email **step.tech.h@gmail.com** everywhere.
5. Report every environment variable value to the owner.

## 1. What changed

### Payments (Razorpay → FamGateway)
| Piece | Before | After |
| --- | --- | --- |
| Client lib | `src/lib/razorpay.ts` (REST + HMAC signatures) | `src/lib/famgateway.ts` (REST `create-order` / `verify-order` / webhook HMAC with the API key as secret) |
| Checkout | Razorpay Checkout modal loaded from `checkout.razorpay.com` | Redirect to FamGateway **hosted checkout** (dynamic QR + UPI intent + live polling). No client-side payment code at all |
| Client payment method | `RAZORPAY` / `COD` (+ public key in env) | `UPI` / `COD` (no public key — server-only `FAMGATEWAY_API_KEY`) |
| Verification | Checkout handler signature `HMAC(order|payment, key_secret)` | Server-to-server `verify-order` (UTR + exact amount match) **and** `X-FamGateway-Signature` HMAC-SHA256 webhook (secret = API key) |
| New routes | `POST /api/checkout/verify` (Razorpay) | `GET /api/checkout/return` (hosted-checkout redirect → authoritative verify → order page), `POST /api/checkout/retry` (fresh session for unpaid order, ownership-checked), `POST /api/webhooks/famgateway` |
| Pending-payment UX | "updates automatically" text | Live status panel polling the gateway's public endpoint; **Try paying again** button on expiry |
| Schema | `payments.razorpayOrderId/razorpayPaymentId/signature`, status enum incl. `AUTHORIZED`, `rzp_order_idx` | `payments.famOrderId/utr/senderName`, status enum incl. `EXPIRED`, `fam_order_idx`; `orders.paymentMethod` enum `[UPI, COD]` |
| CSP | Razorpay script/frame/connect hosts | `famgateway.in` in `img-src` (QR) + `connect-src` (public polling); payment page is a top-level redirect (no frame-src) |
| Admin UX | Payment row showed razorpay ids | Shows `UTR <utr>` (bank reference); invoices print the UTR |
| Env | `RAZORPAY_KEY_ID/KEY_SECRET/WEBHOOK_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID` | `FAMGATEWAY_API_KEY` only |

Shared idempotent confirmation lives in `src/lib/payments.ts` (`confirmFamPayment`):
webhook / return / verify all funnel through it — gateway-authoritative check,
exact amount match against the server-computed total, mark-PAID exactly once.

Hardening found during live testing: FamGateway's SSRF firewall rejects
private/loopback `webhook_url` values, so the lib only forwards public
`https://` webhook URLs (local dev relies on return/verify paths — documented).

### Content (all footer pages, DB-backed `site_pages`, re-seeded live)
- **About Us / Our Story** — founder section naming **Utkarsh Maurya**.
- **Payment Information** — UPI via FamGateway, UTR verification, session
  validity, COD, security notes.
- **Refund & Return / Cancellation / Shipping & Delivery** — complete
  timelines, eligibility, refund methods (manual UPI reversal — non-custodial
  gateway), reverse pickup, custom-order terms.
- **Privacy Policy** — collection, cookies, payments, third parties
  (Appwrite, FamGateway, courier), rights, grievance officer (Utkarsh Maurya).
- **Terms & Conditions, FAQ, Contact, Site Map** — updated consistently.
- Contact/enquiry email **step.tech.h@gmail.com** in: footer component,
  store settings, all pages, `ADMIN_EMAIL` (admin order notifications).

### Tooling
- `scripts/appwrite-migrate-famgateway.ts` — one-time live migration (drops
  the verified-empty payments/orders tables; setup recreates them).
- `scripts/appwrite-setup.ts` — schema updated for fresh installs.
- `scripts/verify-env.ts` — FamGateway check replaces Razorpay checks; project
  id regex fixed for 20-char ids (the owner's project id is 20 hex chars).
- `.env.example`, `README.md`, `docs/DEPLOYMENT.md` — updated end-to-end.

## 2. What was verified LIVE (with the owner's real accounts)

| Check | Result |
| --- | --- |
| Appwrite: endpoint + project id + API key | PASS — databases/tables/rows all callable |
| FamGateway: `create-order` with the owner's key | PASS — returns `order_id`, hosted checkout URL, merchant UPI `mauryautkarsh@fam`, 10-minute expiry |
| FamGateway: `verify-order` (header auth) | PASS — `pending` for a fresh session, `expired` for an old one |
| FamGateway: public `checkout-status` | PASS |
| DB migration (payments/orders tables) | PASS — enums `[UPI, COD]` and `[CREATED, CAPTURED, FAILED, EXPIRED, REFUNDED]`, `fam_order_idx`, old columns gone |
| Re-seed of 12 content pages | PASS — founder/email/FamGateway present; old email/Razorpay absent; store settings email updated |
| COD checkout e2e (live server + live DB) | PASS — order created, stock decremented atomically, order number `SR-YYYY-NNNNNN` |
| UPI checkout (live) | PASS — order `PENDING_PAYMENT` + payment row + real FamGateway session + hosted checkout URL returned |
| Webhook forged signature | PASS — rejected with 400 |
| Webhook valid HMAC signature | PASS — order flipped to `PAID/CONFIRMED`, UTR + sender recorded |
| Webhook replay | PASS — idempotent no-op |
| Verify route on pending session | PASS — `{ok:false, status:"pending"}` |
| Return route | PASS — 307 redirect to the order page after server-side verification |
| Retry route | PASS — 403 without ownership cookie, fresh session with it, 409 on a PAID order; previous session marked `EXPIRED` |
| All 9 footer pages over HTTP | PASS — 200 + new content |
| Checkout page | PASS — "Pay with UPI" + "Cash on Delivery" both rendered |
| Admin guard (anonymous → /admin) | PASS — still 404 (3-layer guard untouched) |
| Cleanup | PASS — test orders/items/events/payments deleted, stock restored (8/8), rate-limit buckets cleared |

## 3. Verification matrix (spec Section O)

| Check | Result |
| --- | --- |
| `bun run typecheck` (tsc --noEmit, strict) | **PASS** — zero errors |
| `bun run lint` (eslint, zero-warning policy) | **PASS** — zero warnings |
| `bun run test` (vitest) | **PASS** — 84 tests (80 before; Razorpay signature tests replaced by FamGateway HMAC + amount-matching tests) |
| `bun run build` with **no** `.env.local` (Vercel-style) | **PASS** — 61 routes, setup mode intact |
| `bun run verify:env` with real values | **PASS** — all required vars valid |
| Live gateway flows | see Section 2 — all PASS |
| Real paid UPI transaction (money actually moving) | **NOT RUN** — requires a real bank UPI payment by the owner. Every code path around it (session creation, webhook verify incl. forged/replay, server-to-server verify, amount match, idempotency, retry, expiry) was verified live against the real gateway. |

## 4. Owner actions to go fully live

1. Vercel → Environment Variables (see README §2 for the full list with values).
2. FamGateway dashboard → Webhooks → add `https://YOUR-DOMAIN/api/webhooks/famgateway`
   (redundant but recommended; per-order webhook URLs are already passed).
3. Place one real ₹-order with your own UPI app to see money land in
   `mauryautkarsh@fam`, then cancel/refund it from your UPI app for testing.
4. Replace the SAMPLE catalogue from `/admin` when ready.
