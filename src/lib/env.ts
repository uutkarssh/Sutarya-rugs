/**
 * Fail-fast environment checks (spec Section M).
 *
 * Required variables throw a clear, actionable error the moment they are
 * used without being set — never a cryptic crash deep in a stack trace.
 * Optional integrations (Razorpay, Resend) degrade gracefully instead.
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

/** Razorpay server credentials or a clear failure. */
export function requireRazorpayCredentials(): { keyId: string; keySecret: string } {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw missing(["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"]);
  return { keyId, keySecret };
}

/** Resend is optional: null when not configured (emails are skipped + logged). */
export function getResendConfig(): { apiKey: string; from: string } | null {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) return null;
  return { apiKey, from };
}

/** Razorpay webhook secret or a clear failure (webhook route only). */
export function requireRazorpayWebhookSecret(): string {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) throw missing(["RAZORPAY_WEBHOOK_SECRET"]);
  return secret;
}
