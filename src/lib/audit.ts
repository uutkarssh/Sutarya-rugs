import "server-only";

import type { Prisma } from "@prisma/client";

import { db } from "@/lib/db";

/**
 * Audit log writer (spec Section J): every admin mutation of products,
 * orders and settings records who changed what.
 * Never logs secrets or payloads — only entity ids and a small diff.
 */
export async function writeAudit(entry: {
  actorProfileId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  diff?: Prisma.InputJsonValue;
}) {
  await db.auditLog.create({
    data: {
      actorProfileId: entry.actorProfileId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      diff: entry.diff,
    },
  });
}
