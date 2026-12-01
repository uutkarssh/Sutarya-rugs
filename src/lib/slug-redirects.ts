import "server-only";

import { Query } from "node-appwrite";

import { createRow, findRow, updateRow, T } from "@/lib/appwrite/tables";
import { mapSlugRedirect, type SlugRedirect } from "@/lib/appwrite/models";

/**
 * Permanent redirects for changed slugs (Fix request 2 §6.3).
 *
 * When an admin edits a product/collection/page/post slug, the OLD slug gets
 * a redirect row here; the storefront's [slug] pages check this table on
 * 404 and issue a PERMANENT redirect (308) to the new URL — no link rot, no
 * lost search rankings.
 */

export type SlugEntity = SlugRedirect["entityType"];

/** Records oldSlug → newSlug (called from admin actions on slug changes). */
export async function recordSlugRedirect(oldSlug: string, entityType: SlugEntity, newSlug: string): Promise<void> {
  if (!oldSlug || !newSlug || oldSlug === newSlug) return;
  const existing = await findRow(T.slugRedirects, [
    Query.equal("fromSlug", oldSlug),
    Query.equal("entityType", entityType),
  ]).catch(() => null);
  if (existing) {
    // A slug may be re-edited — keep the newest target.
    await updateRow(T.slugRedirects, existing.$id, { toSlug: newSlug }).catch(() => {});
    return;
  }
  await createRow(T.slugRedirects, crypto.randomUUID().replace(/-/g, ""), {
    fromSlug: oldSlug,
    entityType,
    toSlug: newSlug,
  }).catch(() => {});
}

/** Finds the current slug for an old one (null = no redirect known). */
export async function findRedirectedSlug(oldSlug: string, entityType: SlugEntity): Promise<string | null> {
  const row = await findRow(T.slugRedirects, [
    Query.equal("fromSlug", oldSlug),
    Query.equal("entityType", entityType),
  ]).catch(() => null);
  if (!row) return null;
  return mapSlugRedirect(row).toSlug;
}
