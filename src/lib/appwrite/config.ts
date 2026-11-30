/**
 * Appwrite environment configuration (server-only values, but this module
 * is dependency-free so both the edge middleware-safe code and server
 * components can use it). See src/lib/appwrite/client.ts for the clients.
 */

export const SESSION_COOKIE_NAME = "sr_session";
export const OAUTH_STATE_COOKIE_NAME = "sr_oauth_state";
export const DEFAULT_DATABASE_ID = "sutarya";

export function getAppwriteConfig(): { endpoint: string; projectId: string; apiKey: string } | null {
  const endpoint = process.env.APPWRITE_ENDPOINT;
  const projectId = process.env.APPWRITE_PROJECT_ID;
  const apiKey = process.env.APPWRITE_API_KEY;
  if (!endpoint || !projectId || !apiKey) return null;
  return { endpoint, projectId, apiKey };
}

export function requireAppwriteConfig(): { endpoint: string; projectId: string; apiKey: string } {
  const config = getAppwriteConfig();
  if (!config) {
    throw new Error(
      "Missing required environment variable(s): APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_API_KEY. " +
        "Copy .env.example to .env.local and fill in the values, or set them in your deployment platform.",
    );
  }
  return config;
}

export function databaseId(): string {
  return process.env.APPWRITE_DATABASE_ID || DEFAULT_DATABASE_ID;
}

/** True while `next build` prerenders routes / collects page data. */
export function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

/** True when Appwrite credentials are present. */
export function isDbConfigured(): boolean {
  return getAppwriteConfig() !== null;
}

const warned = new Set<string>();
function warnOnce(label: string, reason: string): void {
  if (warned.has(label)) return;
  warned.add(label);
  console.warn(`[sutarya] ${label}: ${reason}`);
}

/**
 * Build-safe Appwrite access for read paths that render during `next build`
 * (ISR pages, generateStaticParams, sitemap) — a Vercel deploy never
 * requires env vars to build.
 *
 * - Not configured → fallback ("setup mode": empty states + visible notice).
 * - Configured → the query runs. A failure during the build phase serves the
 *   fallback (never blocks a deployment); at runtime a failure is a real
 *   error and is re-thrown (never masked).
 */
export async function withData<T>(label: string, fallback: T, query: () => Promise<T>): Promise<T> {
  if (!isDbConfigured()) {
    warnOnce(label, "Appwrite env vars are not set — serving fallback data (setup mode).");
    return fallback;
  }
  try {
    return await query();
  } catch (error) {
    if (isBuildPhase()) {
      warnOnce(label, `query failed during build, serving fallback. Cause: ${String(error)}`);
      return fallback;
    }
    throw error;
  }
}
