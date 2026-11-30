import { NextResponse, type NextRequest } from "next/server";

import { trackOrder } from "@/lib/track";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";

/**
 * POST /api/track-order — public order tracking (spec Section I): the order
 * number alone is never enough; the email or phone used at checkout must
 * match. Rate limited per IP.
 */
export async function POST(request: NextRequest) {
  if (!(await rateLimit("contact", clientIpFromHeaders(request.headers)))) {
    return NextResponse.json({ error: "Too many requests. Please wait a minute." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const result = await trackOrder(body);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  // The form expects { ok, order } — returning the bare order object was a
  // pre-existing Phase 7 bug (successful lookups always showed "not found").
  return NextResponse.json({ ok: true, order: result.order });
}
