import "server-only";

import { db } from "@/lib/db";

/**
 * DB-backed fixed-window rate limiter (spec Section L) — works on serverless
 * because the window state lives in Postgres, not process memory.
 *
 * Limits are enforced per key (e.g. "login:1.2.3.4"). Each window counts
 * requests; expired buckets are swept opportunistically.
 */
export type RateLimitRule = { limit: number; windowSeconds: number };

export const RATE_LIMITS = {
  checkout: { limit: 10, windowSeconds: 60 },
  login: { limit: 5, windowSeconds: 60 },
  signup: { limit: 5, windowSeconds: 60 },
  passwordReset: { limit: 3, windowSeconds: 60 },
  contact: { limit: 5, windowSeconds: 60 },
  enquiry: { limit: 5, windowSeconds: 60 },
  review: { limit: 5, windowSeconds: 60 },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitName = keyof typeof RATE_LIMITS;

/** Returns true when the request is allowed; false when over the limit. */
export async function rateLimit(name: RateLimitName, identifier: string): Promise<boolean> {
  const rule = RATE_LIMITS[name];
  const now = new Date();
  const windowStart = new Date(Math.floor(now.getTime() / (rule.windowSeconds * 1000)) * rule.windowSeconds * 1000);
  const key = `${name}:${identifier}`;
  const expiresAt = new Date(windowStart.getTime() + rule.windowSeconds * 1000);

  try {
    // Atomic upsert-and-count: increments the current window in one statement.
    const result = await db.$queryRaw<{ count: number }[]>`
      INSERT INTO "RateLimitBucket" ("id", "key", "windowStart", "count", "expiresAt")
      VALUES (gen_random_uuid()::text, ${key}::text, ${windowStart}::timestamp, 1, ${expiresAt}::timestamp)
      ON CONFLICT ("key", "windowStart")
      DO UPDATE SET "count" = "RateLimitBucket"."count" + 1
      RETURNING "count" as count
    `;
    const count = Number(result[0]?.count ?? 1);

    // Opportunistic sweep of expired buckets (cheap, indexed on expiresAt).
    if (Math.random() < 0.05) {
      await db.rateLimitBucket.deleteMany({ where: { expiresAt: { lt: now } } });
    }

    return count <= rule.limit;
  } catch (e) {
    // Fail open on limiter infrastructure errors? NO — fail CLOSED for
    // security-sensitive endpoints is safer, but a limiter outage would
    // block all orders. Compromise: log and allow (the limiter is a
    // protection layer, not the primary control). Database errors on the
    // main path will still fail the request.
    console.error("[rate-limit] error:", e instanceof Error ? e.message : "unknown");
    return true;
  }
}

/** Extracts the best client IP from proxy headers (best effort). */
export function clientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0].trim();
    if (first) return first;
  }
  return headers.get("x-real-ip") ?? "unknown";
}
