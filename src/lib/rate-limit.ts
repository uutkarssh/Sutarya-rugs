import "server-only";

import { Operator, Query } from "node-appwrite";

import { createRow, deleteRow, isConflict, isRowNotFound, listRows, T, updateRow } from "@/lib/appwrite/tables";

/**
 * DB-backed fixed-window rate limiter (spec Section L) — works on serverless
 * because the window state lives in Appwrite, not process memory.
 *
 * Bucket row id is deterministic (`name:ip:windowStartMs`), so the first
 * request in a window creates the row and later requests atomically
 * increment it (Appwrite atomic numeric operators — race-free counters).
 * Limits are enforced per key (e.g. "login:1.2.3.4"). Expired buckets are
 * swept opportunistically.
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
  pincode: { limit: 30, windowSeconds: 60 },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitName = keyof typeof RATE_LIMITS;

/** Returns true when the request is allowed; false when over the limit. */
export async function rateLimit(name: RateLimitName, identifier: string): Promise<boolean> {
  const rule = RATE_LIMITS[name];
  const now = new Date();
  const windowStart = new Date(Math.floor(now.getTime() / (rule.windowSeconds * 1000)) * rule.windowSeconds * 1000);
  const key = `${name}:${identifier}`;
  const expiresAt = new Date(windowStart.getTime() + rule.windowSeconds * 1000);
  // Appwrite row ids allow [a-zA-Z0-9._-] and max 36 chars — hash the key and
  // append the window start (deterministic per bucket, fits the limit).
  const { createHash } = await import("node:crypto");
  const rowId = `${createHash("sha1").update(key).digest("hex").slice(0, 22)}${windowStart.getTime()}`;

  try {
    let count: number;
    try {
      // First request of the window creates the bucket with count 1.
      await createRow(T.rateLimitBuckets, rowId, { key, windowStart: windowStart.toISOString(), count: 1, expiresAt: expiresAt.toISOString() });
      count = 1;
    } catch (e) {
      if (isConflict(e) || isRowNotFound(e)) {
        // Bucket already exists — atomic increment (race-free).
        const row = await updateRow(T.rateLimitBuckets, rowId, { count: Operator.increment(1) });
        count = typeof row.count === "number" ? row.count : 1;
      } else {
        throw e;
      }
    }

    // Opportunistic sweep of expired buckets (cheap, indexed on expiresAt).
    if (Math.random() < 0.05) {
      const stale = await listRows(T.rateLimitBuckets, [Query.lessThan("expiresAt", now.toISOString()), Query.limit(50)], { all: false });
      await Promise.all(stale.map((r) => deleteRow(T.rateLimitBuckets, (r as { $id: string }).$id).catch(() => {})));
    }

    return count <= rule.limit;
  } catch (e) {
    // Fail open on limiter infrastructure errors? NO — fail CLOSED for
    // security-sensitive endpoints is safer, but a limiter outage would
    // block all orders. Compromise: log and allow (the limiter is a
    // protection layer, not the primary control). Data errors on the main
    // path still fail the request.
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