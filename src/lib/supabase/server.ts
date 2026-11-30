import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { getPublicSupabaseConfig } from "@/lib/env";

/**
 * Server-side Supabase client bound to the request cookie jar (RSC, server
 * actions, route handlers). Returns null when Supabase is not configured —
 * callers treat that as "not signed in" (fail-safe, never fail-open).
 */
export async function getSupabaseServer() {
  const config = getPublicSupabaseConfig();
  if (!config) return null;

  const cookieStore = await cookies();

  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server components cannot set cookies — the middleware refreshes
          // the session instead. Safe to ignore here.
        }
      },
    },
  });
}
