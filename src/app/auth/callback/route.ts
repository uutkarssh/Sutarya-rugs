import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { ensureProfile } from "@/lib/auth/profile";
import { getPublicSupabaseConfig } from "@/lib/env";

/**
 * Auth callback: exchanges the Supabase code for a session (Google sign-in,
 * email verification, password reset) and idempotently creates the Profile
 * row on first login. Session cookies are persisted through the cookies()
 * API, which route handlers can write to.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next") ?? "/";
  // Only allow internal redirects.
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";

  const config = getPublicSupabaseConfig();
  if (!config) {
    return NextResponse.redirect(`${origin}/login?error=auth_not_configured`);
  }

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  try {
    const { createServerClient } = await import("@supabase/ssr");
    const cookieStore = await cookies();

    const supabase = createServerClient(config.url, config.anonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        },
      },
    });

    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user?.email) {
      return NextResponse.redirect(`${origin}/login?error=invalid_code`);
    }

    // Idempotent profile creation/linking (never touches role).
    await ensureProfile({
      id: data.user.id,
      email: data.user.email,
      name: (data.user.user_metadata?.name as string | undefined) ?? null,
      phone: (data.user.user_metadata?.phone as string | undefined) ?? null,
    });

    return NextResponse.redirect(`${origin}${next}`);
  } catch (e) {
    // Log only the message, never tokens or full payloads.
    console.error("[auth/callback] failed:", e instanceof Error ? e.message : "unknown");
    return NextResponse.redirect(`${origin}/login?error=callback_failed`);
  }
}
