/**
 * Canonical site URL helper — single source of truth for absolute URLs
 * (canonical links, JSON-LD, Open Graph, sitemap).
 *
 * Resolution order: explicit NEXT_PUBLIC_SITE_URL, then the Vercel
 * production domain, then the deployment URL Vercel injects (preview
 * deployments), then localhost for local development. This keeps canonical
 * links and the sitemap correct on Vercel even before the owner sets
 * NEXT_PUBLIC_SITE_URL to the custom domain.
 */
function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");

  const vercelProduction = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercelProduction) return `https://${vercelProduction.replace(/\/$/, "")}`;

  const vercelDeployment = process.env.VERCEL_URL;
  if (vercelDeployment) return `https://${vercelDeployment.replace(/\/$/, "")}`;

  return "http://localhost:3000";
}

export const siteUrl = resolveSiteUrl();
