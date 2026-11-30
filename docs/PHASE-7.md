# Phase 7 Report — Account Area, Tracking, Custom Order, Wholesale, Content Pages, Blog, Reviews

Phase 7 of 8. The customer-facing half of the remaining spec routes, plus the
product-page reviews loop.

## 1. What was built

- **Account area** — session-guarded layout (guests redirected to sign-in):
  order history, order detail (ownership-checked — a user can only read
  their own orders), address book (add/edit/delete/set-default with
  server-side ownership enforcement), profile (name/phone).
- **Order tracking** — `/track-order` (public) with order number + email or
  phone; `POST /api/track-order` rate limited 5/min/IP; matching email OR
  last-10-digits phone required (order number alone never suffices, spec
  K.7); progress timeline, courier + AWB, item list, full history.
- **Custom order + wholesale forms** — shared validated enquiry form with
  optional desired size and reference-photo uploads
  (`POST /api/uploads/enquiries`: MIME allowlist, 5 MB cap, random UUID
  names, dedicated bucket, rate limited); submissions stored as Enquiry rows
  visible in the Phase 6 admin inbox.
- **DB-backed content pages** — `/pages/[slug]` renders published SitePage
  markdown safely; unknown/unpublished slugs → true 404 (metadata notFound).
- **Public blog** — `/blog` index and `/blog/[slug]` post pages with cover
  images, SEO metadata, ISR.
- **Product reviews** — approved reviews render on the product page; the
  submission form is offered only to signed-in verified buyers (a DELIVERED
  order containing that product, no existing review — both checks
  server-side in the action); submissions enter PENDING moderation; approval
  revalidates the product page.
- **Safe markdown** — `SafeMarkdown` (react-markdown + GFM, raw HTML not
  enabled, default URL transform strips `javascript:`) used by pages, blog
  and the admin preview.

## 2. Requirement checklist (Section O)

| Requirement | Result | Evidence |
| --- | --- | --- |
| F: /account, /account/orders, /account/orders/[id], /account/addresses, /account/profile | PASS | All built; /account redirects to /login when signed out (307 observed) |
| F: /track-order (order number plus email or phone) | PASS | Live E2E below |
| F: /custom-order and /wholesale with photo upload | PASS | Pages + validated upload route (live upload needs Supabase storage) |
| F: /blog and /blog/[slug] | PASS | 200 with seeded sample post |
| F: /pages/[slug] for all 12 content pages | PASS | Seeded pages render; unknown slug → true 404 |
| G/I: reviews — approved-only display, one per profile per product, delivered purchases only | PASS | Server-side eligibility in page + action; moderation queue from Phase 6 |
| L: ownership checks (own orders, own addresses) | PASS | Order query scoped by profileId; address mutations scoped by profileId |
| L: rate limiting on public endpoints | PASS | Live: track-order burst → 429 after the 5/min window |
| L: file upload checks on the enquiry route | PASS (code) | MIME/size/random-name enforced; live upload NOT RUN (no Supabase Storage) |
| Typecheck / lint / build / tests | PASS | tsc clean; eslint 0/0; 58-page build; 69/69 |

## 3. Commands run and real output summary

- Build: 58 pages (10 new routes added).
- Route probes: all public routes 200; `/pages/no-such-page` → 404; `/account*` → 307 to login when signed out.
- Track-order E2E (live server + real order SR-2026-000001):
  - number + matching email → 200 with items + timeline;
  - number + wrong email → 404 with a non-revealing message;
  - number + matching phone → 200;
  - malformed number → rejected;
  - 7 rapid requests → `200 429 429 429 429 429 429` (limiter engaged exactly at the window).
- Typecheck/lint clean on first full run after the phase (one earlier unused-import warning fixed in flight).

## 4. Known issues and assumptions

1. Account-area screens are code + route verified; a signed-in click-through needs Supabase (owner's matrix).
2. Enquiry attachment upload returns a clear 503 without Supabase Storage configured; the form degrades to text-only submission in that case.
3. Review photos: collection UI intentionally omitted at launch (assumption from Phase 0); the schema field and moderation display support them if enabled later.
4. The track-order API returns 404 for malformed input as well as mismatches — deliberately uniform so the endpoint reveals nothing about which part failed.

## 5. How to run locally

```bash
bun run dev
# /track-order works with any seeded order number + its email
```

## 6. Next phase

Phase 8 — full security review (Section L), performance pass, complete
verification protocol (Section N), final README + deployment guide, and the
final push to GitHub.
