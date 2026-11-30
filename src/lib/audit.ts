import "server-only";

import { ID } from "node-appwrite";

import { createRow, T } from "@/lib/appwrite/tables";
import { jsonText } from "@/lib/appwrite/models";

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
  diff?: Record<string, unknown> | null;
}) {
  await createRow(T.auditLogs, ID.unique(), {
    actorProfileId: entry.actorProfileId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    diff: entry.diff ? jsonText(entry.diff) : null,
  });
}
