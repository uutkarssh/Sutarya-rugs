"use client";

import { createBrowserClient } from "@supabase/ssr";

import { requirePublicSupabaseConfig } from "@/lib/env";

/**
 * Browser Supabase client (auth only). Cookie-based sessions via
 * @supabase/ssr so the server can read the session from cookies.
 *
 * NOTE: this module reads NEXT_PUBLIC_* vars, which are safe to expose.
 * It throws a clear error at call time if they are not configured —
 * callers (auth pages) catch it and show a friendly message.
 */
export function getSupabaseBrowser() {
  const { url, anonKey } = requirePublicSupabaseConfig();
  return createBrowserClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

/** True when Supabase auth is configured on this deployment. */
export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}
