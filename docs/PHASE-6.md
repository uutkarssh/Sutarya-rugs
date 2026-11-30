# Phase 6 Report — Admin Orders, Customers, Enquiries, Reviews, Coupons, Blog, Pages, Settings, Dashboard, Audit

Phase 6 of 8. The complete admin panel per Section J, every mutation behind
`requireAdmin()` + Zod + audit log + revalidation.

## 1. What was built

- **Orders** — list with search (number/email/phone) + status/payment filters
  + pagination; order detail with items, totals, customer block (guest or
  profile), payment records, full status timeline; **OrderActions** panel:
  allowed-transitions-only status select (blocked moves are rejected
  server-side), cancellation that restores stock for un-fulfilled orders,
  courier + tracking number, "mark COD collected" (creates a CAPTURED payment
  record), internal notes. Printable **invoice** and **packing slip** pages
  (print CSS + auto window.print, no PDF library).
- **Customers** — searchable list with role badge, order count, lifetime
  value (cancelled excluded), latest order link.
- **Enquiries** — inbox for custom orders / wholesale / contact with type
  filter, status changes (NEW/IN_PROGRESS/CLOSED), reply-by-email and
  WhatsApp links, attachment links.
- **Reviews** — moderation queue (pending first) with approve/reject;
  approved reviews revalidate the product page.
- **Coupons** — CRUD with a validated dialog (percent 1–100 or flat ₹, min
  order, cap, usage limit, window, active); coupons referenced by orders are
  deactivated instead of deleted.
- **Blog & Pages** — markdown editor with live preview (react-markdown
  without raw HTML — XSS-safe), slug/SEO/publish controls; new + edit pages.
- **Settings** — store details (incl. WhatsApp number driving the storefront
  buttons), announcement bar, shipping weight-band editor + free threshold,
  COD enable + limit, low-stock threshold. All writes revalidate the
  storefront layout.
- **Dashboard** — today/month orders + revenue (IST boundaries, cancelled
  excluded), pending orders, new enquiries, low-stock list, top products,
  recent orders, and a 7-day revenue bar chart in pure CSS (no chart
  library — stays inside the Vercel lightweight budget).
- **Audit** — every action above writes an AuditLog row with actor, action,
  entity and diff.

## 2. Requirement checklist (Section O)

| Requirement | Result | Evidence |
| --- | --- | --- |
| J: orders list with status/payment filters + search; detail with items, address, payment record, timeline | PASS | Pages built; detail query verified live (SR-2026-000001: 1 item, 1 event, payment record) |
| J: allowed status transitions only (DELIVERED cannot go back) | PASS | `canTransition` enforced in UI (only legal moves offered) and re-enforced in the action; unit-tested map |
| J: courier + tracking, internal notes, cancel with stock restore, mark COD paid | PASS | actions/admin/orders.ts — stock restore uses `shouldRestoreStock` (unit-tested); COD payment record created |
| J: printable invoice + packing slip | PASS | /admin/orders/[id]/invoice + /packing-slip (404 without session, verified live) |
| J: customers list + order history per customer | PASS | Page with LTV calc; guest checkouts correctly show no profile |
| J: enquiries inbox with status + reply by email/WhatsApp | PASS | enquiry-list.tsx |
| J: reviews approve/reject | PASS | review-moderation.tsx + moderation action |
| J: coupons CRUD with validation rules | PASS | Server-side Zod with cross-field rules; deactivate-not-delete when referenced |
| J: blog + pages markdown editor with preview | PASS | content-editor.tsx (safe preview, no raw HTML) |
| J: settings — store details, WhatsApp, announcement, free-shipping threshold, weight-band rates, COD flag + limit | PASS | settings page + 5 audited actions, all revalidating the storefront |
| J: dashboard — today/month orders + revenue, pending, low stock (configurable), new enquiries, top products, small chart | PASS | Verified live: 3 orders, ₹6,744.10 revenue (exactly 239810+169800+264800), 3 pending, top products correct |
| J: audit log for products, orders and settings | PASS | writeAudit in every action; profile.promote_admin verified live in Phase 2 |
| H: non-admins get 404 on every admin route | PASS | Live: all 13 admin routes (incl. invoice/packing-slip and [id] detail) return 404 without a session |
| Typecheck / lint / build / tests | PASS | tsc clean; eslint 0/0; 48-page build; 69/69 |

## 3. Commands run and real output summary

- `bun run typecheck` first run: 5 errors (a malformed CardHeader JSX pair in the order detail; Date-vs-string client prop types; a Prisma enum filter; an aggregate possibly-undefined; a Select generic) — all fixed; second run clean.
- `bun run lint` first run: 1 error + 4 warnings (`<a>` instead of `Link`, unused variable/import/type) — all fixed → 0/0.
- Build: 48 pages green.
- Runtime: all 13 admin routes 404 without a session (orders, customers, enquiries, reviews, coupons, blog, blog/new, pages, pages/new, settings, order detail, invoice, packing slip).
- Admin query verification on the real DB (using the three Phase 5 E2E orders): dashboard numbers exact (revenue 674410p), top products correct, order detail complete, guest orders correctly unlinked from profiles.

## 4. Known issues and assumptions

1. Clicked-through admin UI interactions (status change, coupon create, settings save) are code-verified with 404-fail-closed routes and verified queries, but a live clicked session needs Supabase (owner's post-deploy matrix).
2. Revenue chart is a CSS bar chart (last 7 days); fine-grained analytics were deliberately not built (spec: "one small chart, no heavy libraries").
3. Review photos: schema field exists; the public submission form (Phase 7) submits text-only at launch (documented assumption from Phase 0).
4. Guest orders do not appear on the customers page (they have no profile) — visible in the orders list as always.

## 5. How to run locally

```bash
bun run dev   # sign in as the admin account, open /admin
```

## 6. Next phase

Phase 7 — account area (orders, addresses, profile), order tracking by
number + email/phone with timeline, custom order + wholesale forms with
uploads, DB-backed content pages, public blog, and the product page reviews
section (approved reviews + verified-buyer submission).
