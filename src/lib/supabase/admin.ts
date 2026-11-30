import "server-only";

import { createClient } from "@supabase/supabase-js";

import { requirePublicSupabaseConfig, requireServiceRoleKey } from "@/lib/env";

/**
 * Service-role Supabase client — bypasses RLS.
 *
 * SECURITY: this module is guarded by `server-only` and additionally blocked
 * from client imports by an ESLint `no-restricted-imports` rule
 * (eslint.config.mjs). It must NEVER be imported from a client component
 * and its key must NEVER be exposed through NEXT_PUBLIC_* variables.
 *
 * Used for: Supabase Storage uploads (product images, enquiry attachments).
 */
export function getSupabaseAdmin() {
  const { url } = requirePublicSupabaseConfig();
  const serviceRoleKey = requireServiceRoleKey();
  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
