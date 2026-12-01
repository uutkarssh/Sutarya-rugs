/**
 * Canonical site URL helper — single source of truth for absolute URLs
 * (canonical links, JSON-LD, Open Graph, sitemap).
 *
 * Resolution order: a VALID public NEXT_PUBLIC_SITE_URL, then the Vercel
 * production domain, then the deployment URL Vercel injects (preview
 * deployments), then localhost for local development.
 *
 * IMPORTANT: NEXT_PUBLIC_SITE_URL is only honoured when it is a real PUBLIC
 * https web address (a custom domain). A localhost/127.0.0.1/private-IP
 * value is IGNORED outside local development — such a value once leaked into
 * the Vercel env (the local-dev block of the env sheet was pasted whole) and
 * would have poisoned every canonical URL and, worse, redirected the entire
 * production site to https://localhost/ via the middleware. Fail-safe: a
 * bad value falls through to the real Vercel domain instead of ever being
 * emitted.
 */

/** True for a host that can actually serve the public internet. */
function isPublicHost(host: string): boolean {
  if (!host) return false;
  const h = host.toLowerCase();
  if (h === "localhost" || h === "127.0.0.1" || h === "0.0.0.0" || h === "[::1]") return false;
  if (h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".test")) return false;
  // Private/reserved IPv4 ranges (10.x, 172.16-31.x, 192.168.x).
  if (/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(h)) return false;
  // A public domain needs at least one dot (e.g. sutaryarugs.in).
  return h.includes(".");
}

/** Parses a candidate URL and returns it only when it is safe to emit. */
function publicHttpsUrl(candidate: string | undefined): string | null {
  if (!candidate) return null;
  try {
    const url = new URL(candidate.trim());
    if (url.protocol !== "https:") return null;
    if (!isPublicHost(url.hostname)) return null;
    return url.origin.replace(/\/$/, "");
  } catch {
    return null;
  }
}

function resolveSiteUrl(): string {
  // 1. Explicit custom domain — only when it is a real public https address.
  const explicit = publicHttpsUrl(process.env.NEXT_PUBLIC_SITE_URL);
  if (explicit) return explicit;

  // 2. Local development: http://localhost is correct here and nowhere else.
  if (process.env.NODE_ENV === "development" && !process.env.VERCEL) {
    const local = process.env.NEXT_PUBLIC_SITE_URL;
    if (local) return local.replace(/\/$/, "");
  }

  // 3. The Vercel production domain (sutarya-rugs.vercel.app).
  const vercelProduction = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercelProduction) return `https://${vercelProduction.replace(/\/$/, "")}`;

  // 4. Preview deployment URL.
  const vercelDeployment = process.env.VERCEL_URL;
  if (vercelDeployment) return `https://${vercelDeployment.replace(/\/$/, "")}`;

  return "http://localhost:3000";
}

export const siteUrl = resolveSiteUrl();
