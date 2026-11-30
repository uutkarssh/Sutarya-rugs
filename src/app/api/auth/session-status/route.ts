import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth/session";

/**
 * GET /api/auth/session-status — tiny endpoint the client CartSync uses to
 * learn whether a session exists, so storefront pages can stay statically
 * cached. Returns only a boolean; never any profile data.
 */
export async function GET() {
  const user = await getSessionUser();
  return NextResponse.json(
    { signedIn: user !== null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
