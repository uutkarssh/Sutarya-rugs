import "server-only";

import { db } from "@/lib/db";

/**
 * Idempotent Profile upsert on first login (spec Section H).
 * Called from the auth callback route. Links an existing profile by email
 * (covers accounts created by admin invite or guest checkout) and creates
 * a fresh one otherwise. Role is never touched here — a user can never
 * elevate themselves to ADMIN (spec: role changes only via owner script).
 */
export async function ensureProfile(authUser: { id: string; email: string; name?: string | null; phone?: string | null }) {
  const email = authUser.email.toLowerCase();

  const byId = await db.profile.findUnique({ where: { id: authUser.id } });
  if (byId) return byId;

  const byEmail = await db.profile.findUnique({ where: { email } });
  if (byEmail) {
    // Same email, new auth identity (e.g. Google sign-in for an existing
    // email account): link it. If the ids differ, this is a Supabase-side
    // identity link — mirror it so past guest orders connect.
    return db.profile.update({ where: { id: byEmail.id }, data: { id: authUser.id } });
  }

  return db.profile.create({
    data: {
      id: authUser.id,
      email,
      name: authUser.name ?? email.split("@")[0],
      phone: authUser.phone ?? null,
      role: "CUSTOMER",
    },
  });
}
