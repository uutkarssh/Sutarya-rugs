import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

/**
 * The Prisma client is constructed lazily (on first property access) instead
 * of at module import. A missing DATABASE_URL therefore cannot crash module
 * import — `next build` page-data collection imports this module on every
 * prerendered route, and a Vercel build runs before the owner has configured
 * environment variables. Queries that actually need the database are guarded
 * by `withDb` below; direct queries surface Prisma's own clear
 * "Environment variable not found: DATABASE_URL" error at request time.
 */
function createLazyPrismaClient(): PrismaClient {
  let client: PrismaClient | undefined;
  return new Proxy({} as PrismaClient, {
    get(_target, prop) {
      client ??= new PrismaClient({ log: ["error", "warn"] });
      const value = (client as unknown as Record<string | symbol, unknown>)[prop];
      return typeof value === "function" ? value.bind(client) : value;
    },
  });
}

export const db = globalForPrisma.prisma ?? createLazyPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

/** True while `next build` prerenders routes / collects page data. */
export function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

/** True when a Postgres connection string is present. */
export function isDbConfigured(): boolean {
  const url = process.env.DATABASE_URL;
  return typeof url === "string" && url.startsWith("postgres");
}

const warned = new Set<string>();
function warnOnce(label: string, reason: string): void {
  if (warned.has(label)) return;
  warned.add(label);
  console.warn(`[sutarya] ${label}: ${reason}`);
}

/**
 * Build-safe database access for read paths that render during
 * `next build` (ISR pages, generateStaticParams, sitemap).
 *
 * Behaviour:
 * - DATABASE_URL missing → fallback is served ("setup mode": the site
 *   renders with empty states and a visible setup notice instead of
 *   crashing; mutating server actions still fail loudly with Prisma's
 *   explicit error).
 * - DATABASE_URL present → the query runs. A failure during the build
 *   phase (e.g. the database is briefly unreachable) serves the fallback
 *   so a deployment is never blocked; at runtime a failure is a real
 *   error and is re-thrown (error boundary / 500 — never masked).
 */
export async function withDb<T>(label: string, fallback: T, query: () => Promise<T>): Promise<T> {
  if (!isDbConfigured()) {
    warnOnce(label, "DATABASE_URL is not set — serving fallback data (setup mode).");
    return fallback;
  }
  try {
    return await query();
  } catch (error) {
    if (isBuildPhase()) {
      warnOnce(label, `query failed during build, serving fallback. Cause: ${String(error)}`);
      return fallback;
    }
    throw error;
  }
}
