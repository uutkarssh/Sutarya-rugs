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
/** True for a host that can actually serve the public internet (redirect
 *  targets must never be localhost/private addresses — a stray local value
 *  in the env once redirected the whole production site to https://localhost/). */
function isPublicHost(host: string): boolean {
  if (!host) return false;
  const h = host.toLowerCase();
  if (h === "localhost" || h === "127.0.0.1" || h === "0.0.0.0" || h === "[::1]") return false;
  if (h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".test")) return false;
  if (/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(h)) return false;
  return h.includes(".");
}

export function middleware(request: NextRequest) {
  // Custom-domain cutover (Fix request 2 §6.8): once NEXT_PUBLIC_SITE_URL is
  // set to the production domain, the old *.vercel.app address answers every
  // request with a PERMANENT (308) redirect to the same path on the new
  // domain — one canonical host for search engines.
  // GUARD: only a real PUBLIC https domain triggers the redirect. A localhost
  // or private value in the env must never redirect anything.
  if (process.env.VERCEL_ENV === "production" && request.nextUrl.host.endsWith(".vercel.app")) {
    try {
      const custom = process.env.NEXT_PUBLIC_SITE_URL ? new URL(process.env.NEXT_PUBLIC_SITE_URL) : null;
      const targetHost = custom?.hostname ?? "";
      if (
        custom &&
        custom.protocol === "https:" &&
        isPublicHost(targetHost) &&
        targetHost !== request.nextUrl.host
      ) {
        const url = request.nextUrl.clone();
        url.host = targetHost;
        url.protocol = "https:";
        url.port = "";
        return NextResponse.redirect(url, 308);
      }
    } catch {
      /* invalid NEXT_PUBLIC_SITE_URL — ignore, serve the site */
    }
  }

  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  if (!hasSession) {
    // No session cookie = definitely signed out (fail-closed): answer at the
    // edge with zero network calls instead of rendering /account just to
    // bounce the guest to the sign-in page (Fix request 2 §5).
    if (request.nextUrl.pathname.startsWith("/admin")) {
      return new NextResponse(null, { status: 404 });
    }
    if (request.nextUrl.pathname.startsWith("/account")) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = `?next=${encodeURIComponent(request.nextUrl.pathname + request.nextUrl.search)}`;
      return NextResponse.redirect(url);
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    // Run on app routes but skip static assets and Next internals.
    "/((?!_next/static|_next/image|favicon.ico|brand/|samples/|.*\\.(?:png|jpg|jpeg|svg|ico|webp|woff2?)$).*)",
  ],
};
