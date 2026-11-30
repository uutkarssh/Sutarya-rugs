import { NextResponse, type NextRequest } from "next/server";

import { trackOrder } from "@/lib/track";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";

/**
 * POST /api/track-order — public order tracking by number + email/phone.
 * Rate limited (5/min/IP) to prevent order-number enumeration.
 */
export async function POST(request: NextRequest) {
  if (!(await rateLimit("contact", clientIpFromHeaders(request.headers)))) {
    return NextResponse.json({ error: "Too many attempts. Please wait a minute." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const result = await trackOrder(body);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }
  return NextResponse.json(result);
}
