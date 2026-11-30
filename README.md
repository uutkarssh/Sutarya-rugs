# Sutarya Rugs

Production-grade e-commerce storefront and admin panel for Sutarya Rugs —
handwoven rugs, carpets and handicrafts from Bhadohi, Uttar Pradesh, India.

**Status: Phase 0 complete (Reference Analysis, project plan, folder structure).**
No application code has been written yet. Development proceeds phase by phase
with a verification report after each phase.

## Stack (planned, per the master build specification)

- Next.js 16 (App Router) + TypeScript (strict)
- Tailwind CSS 4 + shadcn/ui
- Supabase: Auth (@supabase/ssr), Postgres via Prisma, Storage
- Razorpay payments + Cash on Delivery
- Zod validation, React Hook Form, Vitest unit tests
- Deployed on Vercel (free tier)

## Documentation

- [docs/PHASE-0.md](docs/PHASE-0.md) — Reference Analysis (Apna-Baithak),
  reuse/change plan, proposed folder structure, confirmed assumptions, risks,
  and the Phase 0 verification report.

## Phase tracker

| Phase | Scope | Status |
| --- | --- | --- |
| 0 | Reference analysis, folder structure, assumptions | Complete — awaiting approval |
| 1 | Setup, design tokens, layout shell, navigation, static pages | Not started |
| 2 | Prisma schema, migrations, seed, Supabase Auth, RLS | Not started |
| 3 | Admin foundation, catalogue management | Not started |
| 4 | Storefront catalogue on real data, SEO | Not started |
| 5 | Cart, checkout, Razorpay + COD, orders, stock, coupons | Not started |
| 6 | Admin orders, customers, enquiries, reviews, settings | Not started |
| 7 | Account area, tracking, custom order, content pages, blog | Not started |
| 8 | Security review, performance pass, final verification, README | Not started |

## Security notice

This repository is public. No secrets, `.env` files, API keys or tokens are ever
committed. All credentials live in Vercel/Supabase environment settings. See
`.env.example` (added in Phase 1) for the full variable list.
