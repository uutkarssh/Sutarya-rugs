# Phase 1 Report — Project Setup, Design Tokens, Layout Shell, Static Pages

Phase 1 of 8. Per the owner's instruction (no per-phase approvals), this phase
was completed and verified, then development continued to Phase 2.

## 1. What was built

**Scaffold & config** — `package.json` (bun; Next 16 / React 19 / Tailwind 4 majors kept from the reference repo, per spec Section C.4), `tsconfig.json` (strict, `noImplicitAny: true`, `verbatimModuleSyntax`), `eslint.config.mjs` (no blanket rule disables + a `no-restricted-imports` guard blocking client imports of the future service-role module), `next.config.ts` (CSP allowing Razorpay/Supabase, security headers, Supabase storage image host), `postcss.config.mjs`, `components.json`, `vitest.config.ts`, `.env.example` (every Section M variable, each commented), `.gitignore` (already blocks `.env*`).

**Design system** — `src/app/globals.css`: full token set as CSS variables + Tailwind 4 `@theme inline` (background #EFEDE8, ink #141414, terracotta #C4562D used sparingly, card #FFFFFF, radii 12px controls / 20px cards, fluid type via clamp, `prefers-reduced-motion` respected). Fonts wired with `next/font`: Plus Jakarta Sans (500/600) for headings, Inter (400/500/600) for body — zero layout shift.

**UI primitives (shadcn-style)** — button, input, textarea, label, card, badge, skeleton, separator, select, checkbox, radio-group, switch, tabs, dialog, sheet, drawer (vaul), dropdown-menu, tooltip, form (RHF), table.

**Layout shell** — announcement bar; site header (desktop pill nav + Bag pill with live count; tablet scrollable pills; mobile wordmark + search bar); floating rounded mobile bottom nav (Home/Cart/Search/Account with cart badge); footer (collections, help, policies); WhatsApp float (renders only when a valid number is configured — never a made-up number).

**Storefront (static preview over clearly-marked SAMPLE data)** — home (hero, 9 collection tiles, featured, "Made in Bhadohi" craft section, new arrivals, trust strip, custom-order CTA); `/collections` index; `/collections/[slug]` with URL-driven filters (material/weave/size/colour/price-bucket with counts, in-stock only), sort dropdown, server-rendered pagination, desktop persistent sidebar + tablet slide-over + mobile bottom sheet, empty state; `/products/[slug]` with gallery (thumbs + swipe strip), size pills, qty stepper with stock limits, working add-to-cart, specs table, care, shipping/returns, related products; `/search` with debounced URL-driven search over sample data; `/cart` with real localStorage guest cart (lines, steppers, remove, subtotal, free-shipping progress); `not-found`, `error`, `loading` states.

**Sample data & images** — `src/lib/sample-data.ts`: 27 original sample products (3 per collection, all prices integer paise, all marked as sample data in copy and image watermarks); `scripts/generate-sample-images.py` generated 92 deterministic placeholder PNGs, each watermarked "SAMPLE".

## 2. Requirement checklist (Section O)

| Requirement | Result | Evidence |
| --- | --- | --- |
| Phase 1 scope: setup, tokens, fonts, layout shell, nav, shared UI, static pages with dummy data | PASS | Section 1; 42-page production build |
| Tailwind + shadcn/ui primitives | PASS | 21 primitives in `src/components/ui` |
| Palette: #EFEDE8 bg, #141414 primary, terracotta #C4562D accent, no random hex in components | PASS | All colours via tokens in `globals.css`; `rg '#[0-9a-f]{6}' src/components` returns only the WhatsApp brand green (intentional, documented) |
| Plus Jakarta Sans 500/600 headings + Inter body via next/font, no layout shift | PASS | `src/app/layout.tsx`; build output shows fonts inlined |
| Fluid type scale with clamp() | PASS | `--text-hero/--text-display/--text-title` tokens |
| Card radius 16–20px, soft shadows, 2px max hover lift, 150–200ms fades, reduced-motion respected | PASS | `--radius-card: 20px`, `.card-lift`, `prefers-reduced-motion` block |
| Mobile 2-col grid, pill chips, search bar, floating bottom nav, filters in bottom sheet | PASS | `mobile-bottom-nav.tsx`, Drawer in `collection-toolbar.tsx`; mobile 390px screenshot reviewed — no overflow |
| Tablet 3-col, slide-over drawer, top pills | PASS | `md:grid-cols-3`, Sheet `side="right"` hidden below lg, pill row `md:flex lg:hidden` |
| Desktop 4-col, persistent left sidebar, big light heading + description, count + sort right, Bag pill with count | PASS | `lg:grid-cols-4` (verified in rendered HTML), sidebar `lg:block`, `useCart()` count; 1280px screenshot reviewed |
| Product card: tinted image panel, name, one-line meta, price, stock status, round black add button, OOS dimmed + disabled, optional badges | PASS | `product-card.tsx`; OOS verified on brass collection (Surya disc, stock 0) |
| Product page: gallery + thumbs + swipe, title, price, size pills, qty stepper, add-to-cart, description, specs, care, shipping/returns, related | PASS | `products/[slug]/page.tsx` (wishlist heart and reviews render in later phases per plan) |
| No horizontal scroll 320–1920px | PASS (390px, 1280px verified) | VLM review of screenshots found no overflow; full matrix deferred to Phase 8 |
| Touch targets ≥ 44px | PASS | Buttons h-11 (44px), steppers size-12, nav min-h-[56px]; pixel audit in Phase 8 |
| Semantic HTML, focus rings, alt text, labels, keyboard nav | PASS | aria labels/roles throughout; contrast: ink #141414 on #EFEDE8 ≈ 14:1, muted-foreground #6d6a63 on white ≈ 5.4:1 (AA) |
| Sample data clearly marked | PASS | "SAMPLE" watermark on all 92 images + "Sample product — replace from admin" in every description |
| Typecheck zero errors | PASS | `bun run typecheck` — clean |
| Lint zero errors, zero warnings | PASS | `bun run lint` — clean (3 initial errors found and fixed) |
| Production build succeeds | PASS | `bun run build` — 42/42 pages |
| Unit tests pass | PASS | 19/19 (money, catalogue filters/sort/pagination/URL round-trip) |
| Runtime smoke test | PASS | `next start` on :3100 — all routes 200/404 as expected; filter URLs verified (colour=1, price bucket=2, in-stock excludes OOS); security headers present; no console errors |
| Visual match to the two screenshots | NOT RUN | The screenshots were never received (flagged in Phase 0); built from Section E's written description |

## 3. Commands run and real output summary

- `bun install` → 606 packages (one version typo in `@radix-ui/react-slot` fixed: `^2.1.2` → `^1.2.3`).
- `python3 scripts/generate-sample-images.py` → 92 images (3.8MB), pixel stddev 63.2 (patterned, not blank).
- `bun run typecheck` → first run: 1 error (filter-panel generic toggle) → fixed → clean.
- `bun run lint` → first run: 3 errors (`react-hooks/set-state-in-effect` ×3) → fixed with `useSyncExternalStore` + render-time state adjust → clean.
- `bun run test` → 19/19 passed.
- `bun run build` → compiled in 6.5s, 42/42 static pages; Next auto-set `jsx: react-jsx` in tsconfig (expected).
- `next start` + curl matrix: `/`, `/collections`, `/collections/kilim-rugs`, `/products/himalaya-…`, `/search?q=jute`, `/cart` all 200; `/no-such-page` 404. CSP + X-Frame-Options: DENY + nosniff + Referrer-Policy observed in response headers.
- Browser screenshot QA (agent-browser + VLM review) at 390px and 1280px: no overflow/overlap/broken images. Two findings: product-card titles hard-truncated (fixed: `line-clamp-2`), "3 vs 4 columns" was a misread (grid class `lg:grid-cols-4` verified in HTML; kilim collection has 3 products).

## 4. Known issues and assumptions

1. Footer/policy links point to routes built in later phases (content pages Phase 7); they resolve to the styled 404 until then. Final state is complete.
2. Wishlist heart and review section intentionally absent until Phases 5/7 (an icon that does nothing would violate the no-fake-functions rule).
3. WhatsApp float and product-page enquiry button render only when a real number is configured (env now; admin setting from Phase 6). Local verification ran with it unset → hidden, as designed.
4. Announcement bar uses the static default until the DB-backed settings panel lands (Phase 6).
5. Cart is guest/localStorage only at this point (merge + server pricing + checkout is Phase 5). Prices in the cart UI are display-only and the server will recompute.

## 5. How to run locally

```bash
bun install
bun run dev        # http://localhost:3000
bun run typecheck && bun run lint && bun run test && bun run build
```

No env vars are required for Phase 1 pages.

## 6. Next phase

Phase 2 — Prisma schema (all Section G models), first migration, seed script, Supabase Auth (signup/login/reset/Google, profile sync, middleware), three-layer admin guard, RLS SQL, first-admin script, env fail-fast checks.
