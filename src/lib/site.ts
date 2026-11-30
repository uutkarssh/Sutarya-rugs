/**
 * Canonical site URL helper — single source of truth for absolute URLs
 * (canonical links, JSON-LD, Open Graph, sitemap).
 */
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sutaryarugs.in").replace(/\/$/, "");
