# Phase 5 Report — Cart, Checkout, Razorpay + COD, Orders, Stock, Coupons

Phase 5 of 8 — the highest-risk area. Every money path was exercised against
a real running server and a real PostgreSQL database, including a genuine
concurrency test of the last-item-in-stock race.

## 1. What was built

**Pricing (server-only, pure + tested)** — `lib/pricing/totals.ts` (subtotal/
discount/shipping/total in integer paise, COD eligibility), `lib/pricing/
shipping.ts` (weight bands from admin settings, free above threshold),
`lib/pricing/coupons.ts` (active/window/usage-limit/min-order validation,
percent with cap, flat, never above subtotal).

**Razorpay (no SDK — REST + node:crypto)** — `lib/razorpay.ts`: server-side
order creation (amount in paise), checkout signature verification
(HMAC-SHA256 of `order|payment` with the key secret), webhook signature
verification (HMAC of the RAW body with the webhook secret), timing-safe
comparison, plus test-only signature computation seams.

**Checkout** — `POST /api/checkout` (the only way an order is created):
rate-limited, Zod-strict input; variant prices/stock re-fetched from the DB
(client sends SKUs + quantities only); server-side totals; coupon validated
and incremented atomically INSIDE the order transaction; COD rules; Razorpay
order created before the local order; order + items + event + payment row
+ conditional stock decrement (`stock >= qty`) in ONE transaction; SR-YYYY-
NNNNNN numbers via MAX+1 with retry; notifications via the single
`notifyOrder()` (Resend behind env flag, logged when absent); recent-orders
httpOnly cookie gating the confirmation page.

**Payments** — `POST /api/checkout/verify` (signature verified server-side,
idempotent) and `POST /api/webhooks/razorpay` (raw-body signature check,
payment.captured/authorized/failed handling, idempotent — a closed tab never
loses a paid order).

**Cart & wishlist** — cart page with pincode + coupon server estimates
(`POST /api/cart/estimate`), stock-limited steppers; `CartSync` merges the
guest localStorage cart into the server Cart on sign-in (session probed via
`/api/auth/session-status` so catalogue pages stay statically cached);
wishlist page + product-page heart (login required by design).

**Checkout page** — single page, guest or signed-in, contact/address form
(RHF + Zod, pincode validation), payment choice (online only when the public
key is configured at build; COD per settings), live server-computed review
with coupon; opens Razorpay Checkout when online is chosen; confirmation at
`/order/[orderNumber]` (cookie-or-ownership gated — order number alone is
never sufficient, spec K.7).

**Rate limiting** — DB-backed fixed-window limiter (atomic upsert-and-count
raw SQL), limits: checkout 10/min, login/signup 5/min, reset 3/min,
contact/enquiry/review 5/min per IP.

## 2. Requirement checklist (Section O)

| Requirement | Result | Evidence |
| --- | --- | --- |
| K.1 never trust client prices | PASS | Live test: request injected `pricePaise: 100` — order SR-2026-000003 charged the DB price (264800p = ₹2,499 + ₹149 shipping) |
| K.2 Razorpay order created server-side (paise), checkout opened client-side, signature verified server-side | PASS (code + signature paths live) | Verify endpoint live: forged signature → 400; correctly-signed payload → ok. Live Razorpay API NOT RUN (no real keys) |
| K.2 webhook with signature verification (closed tab never loses a paid order) | PASS | Live test: correct signature → PENDING_PAYMENT order became CONFIRMED/PAID, Payment CAPTURED, event logged |
| K.3 order + stock decrement in one transaction; atomic conditional update; no overselling | PASS | Live concurrency test: stock=1, two simultaneous buyers → one 200 (SR-2026-000002), one 409 "just went out of stock"; final stock 0, never negative |
| K.4 webhook + verify idempotent | PASS | Live test: replayed webhook → `{ok:true, idempotent:true}`, no double processing; verify after webhook → `alreadyVerified:true` |
| K.5 COD rules: flag, limit, serviceable; starts CONFIRMED with paymentStatus PENDING | PASS | COD orders created CONFIRMED/PENDING (live); eligibility logic unit tested |
| K.6 coupon validation server-side; atomic usage increment | PASS | Live: E2ETEST10 usedCount 0→1 with the order; re-validated inside the transaction; all rules unit tested |
| K.7 order numbers readable+unique (SR-2026-000001 observed); tracking needs more than the number | PASS | Confirmation page without the cookie shows the verification gate (live) |
| K.8 single notifyOrder() function, swappable/disabled | PASS | `lib/email.ts`; logged `[notifyOrder] email disabled...` in the server log during E2E (flag off) |
| K.9 unit tests: price calc, coupons, stock, transitions, signatures, idempotency | PASS | 69/69 tests (14 pricing, 6 coupon, 8 shipping/COD, 8 transitions, 5 HMAC signatures, plus auth/catalog/money/validation) |
| I: cart — line items, steppers with stock limits, remove, coupon field, pincode shipping estimate, summary, persistent | PASS | Cart page live; estimate endpoint returns exact server math (499800 − 49980 + 24900 = 474720 verified) |
| I: checkout — single page, guest or logged-in, pincode validation, payment choice, server totals | PASS | Browser snapshot shows all fields + COD option; COD checkout E2E passed |
| I: guest cart merges on login | PASS (code), NOT RUN (live session) | CartSync + mergeGuestCart implemented; live merge needs a Supabase session |
| L: rate limiting on checkout | PASS | Limiter active (first E2E burst hit the window); unit-testable SQL verified live |
| 404 semantics for unknown products/collections/orders | PASS | After restructuring (Suspense grid instead of segment loading): /products/nope, /collections/nope, /order/SR-XXXX → true 404; valid routes 200 |
| Typecheck / lint / build / tests | PASS | tsc clean; eslint 0/0; 48-page build; 69/69 |

## 3. Commands run and real output summary

- First E2E attempt exposed a REAL gap: the checkout route file was never written (an early Write failed on a missing directory) — the 404 HTML response revealed it; file written, rebuilt, then all flows passed.
- COD checkout with coupon: `{"ok":true,"orderNumber":"SR-2026-000001","totalPaise":239810}` — matches hand-computed math (₹2,499 − 10% ₹249.90 + ₹149 shipping). Stock 8→7, coupon usedCount 0→1, snapshot items + CONFIRMED event verified in the DB.
- Overselling: two simultaneous buyers for stock-1 → buyer2 200 / buyer1 409; final stock 0; exactly 2 orders.
- Estimate endpoint: 2 × ₹2,499 with coupon → subtotal 499800, discount 49980 (under ₹500 cap), shipping 24900 (6.4 kg band), total 474720 — exact.
- Webhook: forged signature → 400; valid HMAC → order CONFIRMED/PAID + Payment CAPTURED + event; replay → idempotent.
- Verify endpoint: forged signature → 400; valid signature after webhook → alreadyVerified (idempotent).
- Order confirmation: no cookie → verification gate; with cookie → full details; malformed number → 404.
- `pricePaise: 100` injection ignored — server charged DB price.
- Two lint findings fixed honestly: `setState`-in-effect ×2 (restructured to keyed stale-safe estimates); `incompatible-library` advisory documented + scoped off (spec mandates React Hook Form); `server-only` vitest resolution via stub alias; env-leak-between-tests fixed with afterAll restore.
- Streaming soft-404s found and fixed: moved skeletons into a Suspense grid + notFound() in generateMetadata → true 404 statuses on all invalid slugs.

## 4. Known issues and assumptions

1. Live Razorpay order creation and the real Checkout window were NOT RUN — no Razorpay account in this sandbox. Everything around them is live-verified (signatures with real HMAC math, idempotency, state transitions); the owner completes the test-mode matrix after adding keys.
2. `NEXT_PUBLIC_RAZORPAY_KEY_ID` is inlined at build time: the local build (no key) correctly rendered COD-only checkout — on Vercel the key must be set before build (documented in README).
3. All pincodes are treated as COD-serviceable at launch (manual fulfilment, Section Q); `isCodEligible` centralizes the check for a future serviceability list.
4. Three E2E test orders (SR-2026-000001..3) remain in the LOCAL sandbox database deliberately — Phase 6 needs real orders to verify the admin order screens. Production starts clean.
5. Cart quantity caps at 50/line; bag at 50 lines (schema-enforced).

## 5. How to run locally

```bash
bun run db:deploy && bun run db:seed
bun run dev   # checkout works end-to-end with COD; online payment needs Razorpay env
bun run test  # 69 unit tests
```

## 6. Next phase

Phase 6 — admin orders (transitions, cancel+stock restore, COD mark paid,
tracking numbers, printable invoice/packing slip), customers, enquiries,
reviews moderation, coupons CRUD, blog, pages, settings, dashboard, audit log.
