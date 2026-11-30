import "server-only";

import { notFound } from "next/navigation";

import { getSessionUser } from "@/lib/auth/session";

/**
 * Admin authorization, layers 2 and 3 (spec Section H):
 *   - call from the admin layout (layer 2) to guard every admin page
 *   - call inside EVERY mutating server action / route handler (layer 3)
 *
 * Non-admins get the standard 404 page — no hint that /admin exists.
 * Returns the admin's profile so actions can write the audit log.
 */
export async function requireAdmin() {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    notFound();
  }
  return user;
}
