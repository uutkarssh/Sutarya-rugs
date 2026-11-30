/**
 * Fail-fast environment checks (spec Section M).
 *
 * Required variables throw a clear, actionable error the moment they are
 * used without being set — never a cryptic crash deep in a stack trace.
 * Optional integrations (FamGateway, Resend) degrade gracefully instead:
 * without FAMGATEWAY_API_KEY the storefront falls back to Cash on Delivery.
 *
 * Appwrite config lives in src/lib/appwrite/client.ts (server-only).
 */

function missing(names: string[]): Error {
  return new Error(
    `Missing required environment variable(s): ${names.join(", ")}. ` +
      `Copy .env.example to .env.local and fill in the values, or set them in your deployment platform. ` +
      `See .env.example for a comment on every variable.`,
  );
}

/** FamGateway API key or a clear failure (server-to-server, server-only). */
export function requireFamGatewayApiKey(): string {
  const apiKey = process.env.FAMGATEWAY_API_KEY;
  if (!apiKey) throw missing(["FAMGATEWAY_API_KEY"]);
  return apiKey;
}

/** True when online UPI payments are configured (checkout page toggle). */
export function isFamGatewayConfigured(): boolean {
  return Boolean(process.env.FAMGATEWAY_API_KEY);
}

/** Resend is optional: null when not configured (emails are skipped + logged). */
export function getResendConfig(): { apiKey: string; from: string } | null {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) return null;
  return { apiKey, from };
}
