import "server-only";

import { cache } from "react";

import { createSessionClient, isDbConfigured } from "@/lib/appwrite/client";
import { getRow, T } from "@/lib/appwrite/tables";
import { mapProfile } from "@/lib/appwrite/models";

export type SessionUser = {
  /** Appwrite auth user id */
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  /** Remembered delivery pincode (asked once — Fix request 2 §4). */
  defaultPincode: string | null;
  role: "CUSTOMER" | "ADMIN";
};

/**
 * Current signed-in user with their Profile row, or null.
 * React `cache` deduplicates within a single request. When Appwrite is not
 * configured or the session cookie is absent/invalid, returns null
 * (fail-closed — never fails open).
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (!isDbConfigured()) return null;

  try {
    const session = await createSessionClient();
    if (!session) return null;
    const user = await session.account.get();
    if (!user.email) return null;

    const raw = await getRow(T.profiles, user.$id);
    if (!raw) return null;
    const profile = mapProfile(raw);

    return {
      id: profile.id,
      email: profile.email,
      name: profile.name,
      phone: profile.phone,
      defaultPincode: profile.defaultPincode,
      role: profile.role,
    };
  } catch {
    // Invalid/expired session secret — not signed in.
    return null;
  }
});
