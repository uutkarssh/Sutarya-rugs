import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE } from "@/lib/appwrite/cookies";

/**
 * Edge middleware (Appwrite SSR port). Appwrite session secrets do not need
 * cookie refreshes (sessions live ~1 year and are validated on every server
 * call), so the only job left here is layer 1 of admin protection
 * (spec Section H): no session cookie => /admin/* is a 404. Role is checked
 * server-side in the admin layout (layer 2) and inside every mutating
 * action (layer 3) — the edge cannot reach the database.
 */
export function middleware(request: NextRequest) {
  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  if (!hasSession && request.nextUrl.pathname.startsWith("/admin")) {
    return new NextResponse(null, { status: 404 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    // Run on app routes but skip static assets and Next internals.
    "/((?!_next/static|_next/image|favicon.ico|brand/|samples/|.*\\.(?:png|jpg|jpeg|svg|ico|webp|woff2?)$).*)",
  ],
};
