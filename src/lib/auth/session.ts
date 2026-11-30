import "server-only";

import { cache } from "react";

import { db } from "@/lib/db";
import { getSupabaseServer } from "@/lib/supabase/server";

export type SessionUser = {
  /** Supabase auth user id */
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  role: "CUSTOMER" | "ADMIN";
};

/**
 * Current signed-in user with their Profile row, or null.
 * React `cache` deduplicates within a single request. When Supabase is not
 * configured, returns null (never fails open).
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await getSupabaseServer();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return null;

  const profile = await db.profile.findUnique({ where: { id: user.id } });
  if (!profile) return null;

  return {
    id: profile.id,
    email: profile.email,
    name: profile.name,
    phone: profile.phone,
    role: profile.role,
  };
});
