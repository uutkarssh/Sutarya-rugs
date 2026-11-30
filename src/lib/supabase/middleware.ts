import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getPublicSupabaseConfig } from "@/lib/env";

/**
 * Session refresh for the middleware (official @supabase/ssr pattern).
 * Keeps the auth cookies fresh on every request. When Supabase is not
 * configured (e.g. static preview builds), the request passes through.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const config = getPublicSupabaseConfig();
  if (!config) return NextResponse.next({ request });

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  // IMPORTANT: do not run code between createServerClient and
  // supabase.auth.getUser() — the middleware throws otherwise.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Layer 1 of admin protection (spec Section H): no session => /admin/* is
  // a 404. Role is checked server-side in the admin layout (layer 2) and in
  // every mutating action (layer 3) because the edge runtime cannot reach
  // the database.
  if (!user && request.nextUrl.pathname.startsWith("/admin")) {
    return new NextResponse(null, { status: 404 });
  }

  return supabaseResponse;
}
