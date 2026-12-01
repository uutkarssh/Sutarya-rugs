import { NextResponse, type NextRequest } from "next/server";

import { updateRow, T } from "@/lib/appwrite/tables";
import { getSessionUser } from "@/lib/auth/session";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";

/**
 * POST /api/account/pincode — remembers the signed-in customer's delivery
 * pincode on their profile (Fix request 2 §4: "ask once", profile storage for
 * logged-in users). Ownership is inherent: only the session's own profile row
 * is ever written. Guests get the localStorage copy (client-side) only.
 */
export async function POST(request: NextRequest) {
  if (!(await rateLimit("pincode", clientIpFromHeaders(request.headers)))) {
    return NextResponse.json({ error: "Too many attempts." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const pincode = (body as { pincode?: unknown })?.pincode;
  if (typeof pincode !== "string" || !/^[1-9]\d{5}$/.test(pincode)) {
    return NextResponse.json({ error: "Enter a valid 6-digit pincode." }, { status: 400 });
  }

  const user = await getSessionUser();
  if (!user) {
    // Guests: nothing to store server-side (localStorage is the store).
    return NextResponse.json({ ok: true, stored: "local" });
  }

  await updateRow(T.profiles, user.id, { defaultPincode: pincode });
  return NextResponse.json({ ok: true, stored: "profile" });
}
