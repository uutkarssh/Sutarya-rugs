# Phase 11 — Fix Pass: Admin Mobile, Products 500, Back-Button, Account, Cards, Cart, Zoom

Scope: the seven reported issues on the deployed site, each fixed at the root
cause. The backend stack (Appwrite) is unchanged — the request said "stay on
Supabase", but the site has run on Appwrite since Phase 9 (also an owner
request); reverting the backend would itself violate "do not change the
database/auth provider", so the current stack was kept as-is.

## Fixes

### 1. Admin mobile layout (360/390/768/1024)
- Dashboard: stat cards, list rows and card headers are now `min-w-0` /
  `flex-wrap` / `truncate` + `shrink-0` badges, so nothing can push a grid
  track wider than the viewport; the "All orders" / "View all" buttons wrap
  instead of clipping.
- Products table: the server→client function prop was removed (see #2) and
  the product cell truncates inside `max-w-56`; tables already scroll inside
  their own `overflow-x-auto` container (verified: 740px of table in a 326px
  container, 0px page overflow).
- Cart page `<ul>` (grid item) got `min-w-0` — long product names previously
  blew out the grid track (371px in a 328px container at 360px).

### 2. Admin > Products "Something came undone"
Root cause (reproduced locally with a real admin session, no log line was
pasted so it was reproduced from scratch):

```
Error: Functions cannot be passed directly to Client Components
{rows: ..., page: 1, totalPages: 2, buildPageHref: function buildPageHref}
```

The server component passed `buildPageHref` (a function) to the client
`AdminProductTable` — functions cannot cross the RSC boundary. Fixed by
passing serializable props (`basePath` + `query`) and building the href
inside the client component.

A SECOND bug was found while testing the products flow end-to-end: product
CREATION was broken because `collectionId` was still validated with Prisma's
`.cuid()` — every real Appwrite row id (hex, may start with a digit) was
rejected. Fixed with the Appwrite row-id pattern.

Error reporting: `src/instrumentation.ts` (onRequestError) now logs every
server error WITH its digest to the server log; `error.tsx` shows the digest
as "Reference: <digest>" in the UI so a browser report can be matched to the
server stack trace. Verified live: digest `3291093891` appeared in both.

### 3. Admin back-button behaviour
- Sidebar navigation uses `router.replace` — history does not pile up.
- On mount the admin shell pushes one guard history entry; a popstate that
  would leave `/admin` is answered with `router.replace` back into the last
  admin page. Verified: back from `/admin/products` and from the admin root
  stays inside `/admin`.
- Exits: the "Sign out" button (clears the Appwrite session, returns to the
  public home — verified: session cookie gone, `/admin` 404s afterwards) and
  a "View store" link that now shows its LABEL on phones too (was icon-only
  below 640px).
- Limits (platform, cannot be worked around): if `/admin` was hard-loaded
  and the history entry below it belongs to another document, repeated Back
  presses eventually traverse cross-document and leave (popstate never
  fires; only a beforeunload prompt could block it, which we deliberately
  avoid). The browser's long-press Back / history menu also bypasses the
  guard. This is a UX nicety, not a security boundary — the real boundary is
  the 3-layer auth guard.

### 4. Customer account logout + password reset
- A visible "Sign out" button now sits in the account header on every
  account page (uses the existing server action that deletes the Appwrite
  session and the httpOnly cookie, then returns home). Verified working.
- "Forgot your password?" was already on /login; the missing piece was a
  REAL end-to-end bug: the recovery email linked to `/auth/reset`, a route
  that does not exist (the page lives at `/reset-password`), so every reset
  email link 404'd. Fixed the URL. Verified end-to-end: request → Appwrite
  recovery created (HTTP 201) → /reset-password?userId&secret renders the
  form → new password set → sign-in with the new password succeeds → the
  owner's original password was restored afterwards.

### 5. Product card layout
- The footer is now a normal-flow flex row (`price block | add button`) with
  a gap — no absolute positioning, so no overlap is possible. The compare-at
  price sits next to the price and wraps below it on narrow cards.
- Name wraps to 2 lines and clamps (line-clamp-2, verified 2-line height).
- Out-of-stock cards show a disabled "Out of stock" pill (verified with a
  temporarily zeroed product: dimmed card, disabled button, no add button).
- The WhatsApp float moved to `calc(88px + safe-area)` (above the bottom
  nav, verified 18px clearance) and the footer got `pb-44 lg:pb-20` so the
  last line is never permanently covered.
- Also fixed while testing: `AddToCartButton` REPLACED its base classes when
  a `className` was passed (the card's `shrink-0` wiped all styling and
  crushed the button to 16px at 320px). It now merges classes; 44px button
  verified at 320px.

### 6. Cart item disappearing 2–3 s after adding
Root cause: NOT stock (42 of 47 seeded variants have stock; the five 0-stock
variants are deliberate). The real bug was `CartSync`: when signed in, it
merged the local cart into the server cart and then CLEARED localStorage —
but the entire cart UI reads localStorage, so every line vanished seconds
after adding (the merge round-trip time). Any signed-in tester (the owner)
saw exactly this.

Fix (mirror architecture): localStorage is the single source of truth the UI
reads. While signed in, CartSync MIRRORS it to the server cart with REPLACE
semantics (quantities set, absent lines removed, empty array clears the
mirror only when the shopper deliberately emptied it — tracked by an
"emptied" marker so a fresh device still RESTORES the account cart). The
restore returns full display lines (name, image, price), announced with a
"Bag restored" toast.

Verified with a real admin session:
- Add while signed in → item still present after 6+ s (was the bug).
- Refresh → items persist.
- Quantity/remove → toast feedback + server mirror updated (checked in the
  database: 2 rows, qty 2 + 1, no double-count after re-login).
- Remove last item → emptied marker set, mirror cleared (0 rows in DB).
- Fresh device (cleared storage) → "Bag restored" toast, cart repopulated.
- Logout → cart persists locally; login → cart unchanged, mirror intact.
- Cart page toasts on every item change (add / quantity / remove).

### 7. Zoom disabled app-wide
- `viewport` export in the root layout: `width=device-width,
  initialScale 1, maximumScale 1, userScalable false` (verified in the
  rendered meta tag).
- `touch-action: manipulation` on html+body (verified computed style) —
  double-tap zoom blocked, scroll/pan and gallery swipes unaffected.
- `ZoomGuard` client component (root layout, covers storefront AND admin):
  `gesturestart/gesturechange/gestureend` preventDefault for iOS Safari
  (verified: synthetic gesturestart is cancelled), Ctrl/Cmd+wheel and
  Ctrl/Cmd +/-/0 keyboard zoom (both verified cancelled).
- All inputs/selects/textareas render at ≥16px (verified computed 16px;
  components moved to text-base + an unlayered CSS floor) so mobile browsers
  never auto-zoom on focus.
- Base text stays 16px; primary tap targets are 44px (Button default h-11,
  inputs h-11, card add button 44px, cart steppers bumped to 44px, sm
  buttons h-10).
- NOT RUN: real Android Chrome / iOS Safari devices (headless desktop
  Chromium only). What cannot be blocked anywhere: the browser menu's zoom
  controls, OS-level magnifiers, and pinch inside embedded webviews that
  swallow gestures before the page sees them. Accessibility note: disabling
  zoom harms low-vision users (WCAG 1.4.4) — owner's explicit decision.

---

## Section O — Verification report

| # | Item | Result | Evidence |
|---|------|--------|----------|
| 1 | Admin pages, no horizontal overflow at 360/390/768/1024 | **PASS** | Headless audit of every admin page + storefront at all 4 widths: `scrollWidth − clientWidth = 0`, plus a clipped-element audit (no element outside viewport except inside scroll containers). Tables scroll internally (740px table in 326px container, 0 page overflow). NOT verified with data: orders/customers tables are empty (no orders yet). |
| 2 | Products list/create/edit/archive/delete + digest logging | **PASS** | List: HTTP 200 (was 500, root cause fixed). Create: real product created via the form (found + fixed the second root cause: `.cuid()` rejected Appwrite ids). Edit: stock 7→12 persisted. Archive: badge flipped to Archived. Delete: confirm dialog → removed from list AND database (products=0, variants=0). Digest: error page shows "Reference: 3291093891", server log prints the same digest with the full stack. |
| 3 | Back-button stays in /admin; exits = Logout + View store | **PASS (with documented limits)** | Back from /admin/products and from /admin root stayed in /admin (guard entry + popstate replace). Sidebar nav uses replace (history count unchanged). "View store" label now visible at 360px (113px wide, verified). Logout clears the session (status endpoint signedIn:false, /admin → 404) and returns home. LIMIT: repeated Back presses through a hard-load boundary eventually leave (cross-document traversal, unblockable); long-press Back / history menu bypasses. |
| 4 | Account logout + forgot/reset password | **PASS** | "Sign out" button visible on every account page (verified click → home, session cleared). "Forgot your password?" link present on /login. Fixed the broken reset URL (/auth/reset → /reset-password). Full loop verified: request → 201 from Appwrite → reset form → password changed → login with new password works → owner's original password restored. Email DELIVERY depends on the Appwrite project's SMTP settings (owner-side; API-level flow fully verified). |
| 5 | Card footer never overlaps (320–1920), 2-line clamp, float + bottom padding | **PASS** | At 320px: price/compare-at and the 44px add button are flex siblings (no overlap possible), compare-at not clipped, name clamps at 2 lines (40px height). OOS card: dimmed + disabled "Out of stock" button (verified with temporarily zeroed stock, restored after). WhatsApp float 18px above the bottom nav; footer pb-44 keeps the last line clear. Found + fixed a crushed-button bug (AddToCartButton className replace → merge). 1920px and mid widths visually consistent by the same flex layout. |
| 6 | Cart item no longer disappears; persistence; toasts; stock | **PASS** | Root cause fixed (CartSync no longer clears the local cart; mirror with replace semantics). Item present after 6+s while signed in (the reported bug). Persistence verified: refresh ✓, logout ✓, login ✓ (mirror not double-counted, checked in DB), fresh-device restore ✓ with "Bag restored" toast. Toasts on add/quantity/remove ✓. OOS shows disabled button ✓. Stock hypothesis disproven: 42/47 variants in stock; the 5 zero-stock variants are realistic and kept for OOS testing. |
| 7 | Zoom disabled everywhere | **PASS (desktop-verified; devices NOT RUN)** | Viewport meta rendered exactly as specified (Next.js Viewport export). touch-action: manipulation computed on html/body. gesturestart + Ctrl+wheel + Ctrl+plus all preventDefault-ed (synthetic events). Inputs compute to 16px. Cannot be blocked (documented): browser-menu zoom, OS magnifiers, webview-swallowed gestures. Real Android/iOS device testing: NOT RUN. |

Typecheck: PASS · Lint: PASS · Tests: 84/84 PASS · `next build`: PASS ·
All browser tests ran against a local production build (`next start`) wired
to the live Appwrite backend with a real admin session.
