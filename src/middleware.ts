import { type NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/middleware";

/**
 * Edge middleware: refreshes the Supabase session cookie on every request
 * and returns 404 for anonymous /admin/* requests (layer 1 of 3).
 */
export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Run on everything except static assets and Next internals, so the
     * session cookie stays fresh across the app.
     */
    "/((?!_next/static|_next/image|favicon.ico|brand/|samples/|.*\\.(?:png|jpg|jpeg|svg|ico|webp|woff2?)$).*)",
  ],
};
