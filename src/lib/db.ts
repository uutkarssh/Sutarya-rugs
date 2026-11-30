import { PrismaClient } from "@prisma/client";

import { requireDatabaseUrl } from "@/lib/env";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

function createPrismaClient(): PrismaClient {
  // Fail fast with a clear message when DATABASE_URL is missing/invalid.
  // Skipped during `next build` page-data collection (no queries run there;
  // NEXT_PHASE is set by Next.js) — the check fires on the first request at
  // runtime instead, where a missing variable actually matters.
  if (process.env.NEXT_PHASE !== "phase-production-build") {
    requireDatabaseUrl();
  }
  return new PrismaClient({ log: ["error", "warn"] });
}

export const db = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
