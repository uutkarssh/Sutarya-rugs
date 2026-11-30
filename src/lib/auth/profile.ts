import "server-only";

import { createRow, getRow, isUniqueViolation, T } from "@/lib/appwrite/tables";
import { mapProfile, type Profile } from "@/lib/appwrite/models";

/**
 * Idempotent Profile upsert on first login (spec Section H).
 * Called from the auth callback / auth server actions. The profile row id IS
 * the Appwrite auth user id (Appwrite guarantees one user per email, so the
 * old "link by email" case cannot produce a second identity). Role is never
 * written here — a user can never elevate (or demote) themselves (spec:
 * role changes only via the owner script).
 */
export async function ensureProfile(
  authUser: { id: string; email: string; name?: string | null; phone?: string | null },
): Promise<{ profile: Profile; created: boolean }> {
  const email = authUser.email.toLowerCase();

  const existing = await getRow(T.profiles, authUser.id);
  if (existing) return { profile: mapProfile(existing), created: false };

  try {
    const row = await createRow(T.profiles, authUser.id, {
      email,
      name: authUser.name ?? email.split("@")[0],
      phone: authUser.phone ?? null,
      role: "CUSTOMER",
    });
    return { profile: mapProfile(row), created: true };
  } catch (e) {
    // Raced another login of the same user — the row now exists.
    if (isUniqueViolation(e)) {
      const raced = await getRow(T.profiles, authUser.id);
      if (raced) return { profile: mapProfile(raced), created: false };
    }
    throw e;
  }
}
