import "server-only";

import { ID, Query, type Models, AppwriteException } from "node-appwrite";

import { createAdminClient, databaseId } from "@/lib/appwrite/client";

/**
 * Typed row helpers over Appwrite TablesDB. All app data access goes through
 * these helpers so pagination, error classification and transactions behave
 * identically everywhere.
 *
 * Row shape conventions (see src/lib/appwrite/models.ts for mappers):
 *   - $id / $createdAt / $updatedAt come from Appwrite (system attributes).
 *   - Column names match the previous Prisma field names exactly, so the
 *     storefront/admin code keeps working against the mapped types.
 *   - JSON columns (shippingAddress, rawPayload, diff, settings value) are
 *     stored as serialized TEXT and parsed by the mappers.
 */

/** Table ids inside the Appwrite database (kept short and stable). */
export const T = {
  profiles: "profiles",
  addresses: "addresses",
  collections: "collections",
  products: "products",
  productVariants: "product_variants",
  productImages: "product_images",
  carts: "carts",
  cartItems: "cart_items",
  wishlistItems: "wishlist_items",
  orders: "orders",
  orderItems: "order_items",
  payments: "payments",
  orderEvents: "order_events",
  reviews: "reviews",
  coupons: "coupons",
  enquiries: "enquiries",
  blogPosts: "blog_posts",
  sitePages: "site_pages",
  siteSettings: "site_settings",
  slugRedirects: "slug_redirects",
  auditLogs: "audit_logs",
  rateLimitBuckets: "rate_limit_buckets",
} as const;

export type TableRow = Record<string, unknown> & Pick<Models.Row, "$id" | "$createdAt" | "$updatedAt">;

/** Zod pattern for ids Appwrite accepts (custom ids + ID.unique()). */
export const ROW_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

function db() {
  return createAdminClient().tables;
}

// ---------------------------------------------------------------------------
// Error classification
// ---------------------------------------------------------------------------

export function isUniqueViolation(e: unknown): boolean {
  return (
    e instanceof AppwriteException &&
    (e.type === "row_unique_constraint_violation" || (e.code === 409 && e.type === "row_unique_constraint_violation"))
  );
}

export function isRowNotFound(e: unknown): boolean {
  return (
    e instanceof AppwriteException &&
    (e.type === "row_not_found" || e.code === 404)
  );
}

/** Optimistic-concurrency failure: a row changed after staging / between read and write. */
export function isConflict(e: unknown): boolean {
  return (
    e instanceof AppwriteException &&
    (e.type === "transaction_conflict" ||
      e.type === "row_unique_constraint_violation" ||
      e.code === 409)
  );
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

/**
 * List rows. When `all` is true (default) every matching row is fetched using
 * cursor pagination (page size 1000) — Appwrite caps a single response.
 * Pass all: false for admin tables that paginate themselves via offset.
 */
export async function listRows<T = TableRow>(
  tableId: string,
  queries: string[] = [],
  opts: { all?: boolean; pageSize?: number } = {},
): Promise<T[]> {
  const { all = true, pageSize = 1000 } = opts;
  const tables = db();
  if (!all) {
    const res = await tables.listRows({ databaseId: databaseId(), tableId, queries: [...queries, Query.limit(pageSize)] });
    return res.rows as unknown as T[];
  }
  const out: T[] = [];
  let cursor: string | undefined;
  for (;;) {
    const q = [...queries, Query.limit(pageSize)];
    if (cursor) q.push(Query.cursorAfter(cursor));
    const res = await tables.listRows({ databaseId: databaseId(), tableId, queries: q });
    out.push(...(res.rows as unknown as T[]));
    if (res.rows.length < pageSize) return out;
    cursor = res.rows[res.rows.length - 1].$id;
  }
}

/** Total number of matching rows (from the list endpoint's total, capped at 5000 by Appwrite). */
export async function countRows(tableId: string, queries: string[] = []): Promise<number> {
  const res = await db().listRows({ databaseId: databaseId(), tableId, queries: [...queries, Query.limit(1)] });
  return res.total;
}

/** Get one row by id, or null when missing. */
export async function getRow<T = TableRow>(tableId: string, rowId: string): Promise<T | null> {
  try {
    const row = await db().getRow({ databaseId: databaseId(), tableId, rowId });
    return row as unknown as T;
  } catch (e) {
    if (isRowNotFound(e)) return null;
    throw e;
  }
}

/** First row matching the queries, or null. */
export async function findRow<T = TableRow>(tableId: string, queries: string[]): Promise<T | null> {
  const rows = await listRows<T>(tableId, queries, { all: false, pageSize: 1 });
  return rows[0] ?? null;
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

export async function createRow<T = TableRow>(
  tableId: string,
  rowId: string,
  data: Record<string, unknown>,
): Promise<T> {
  const row = await db().createRow({ databaseId: databaseId(), tableId, rowId, data });
  return row as unknown as T;
}

export async function updateRow<T = TableRow>(
  tableId: string,
  rowId: string,
  data: Record<string, unknown>,
): Promise<T> {
  const row = await db().updateRow({ databaseId: databaseId(), tableId, rowId, data });
  return row as unknown as T;
}

/** Create or replace by row id. Appwrite upserts: existing ids are updated, new ids created. */
export async function upsertRow<T = TableRow>(
  tableId: string,
  rowId: string,
  data: Record<string, unknown>,
): Promise<T> {
  const row = await db().upsertRow({ databaseId: databaseId(), tableId, rowId, data });
  return row as unknown as T;
}

export async function deleteRow(tableId: string, rowId: string): Promise<void> {
  await db().deleteRow({ databaseId: databaseId(), tableId, rowId });
}

// ---------------------------------------------------------------------------
// Transactions (Appwrite optimistic multi-row transactions)
// ---------------------------------------------------------------------------

/**
 * Multi-row transaction. Operations are staged against the transaction and
 * applied atomically on commit. Appwrite uses optimistic concurrency: if any
 * row touched by the transaction changes between staging and commit, the
 * commit fails with 409 transaction_conflict and NOTHING applies.
 *
 * On any thrown error the transaction is rolled back explicitly (never left
 * pending; abandoned transactions also expire via their TTL).
 */
export async function runTransaction<T>(
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  const tables = db();
  const transaction = await tables.createTransaction({ ttl: 60 });
  const tx = new Transaction(tables, transaction.$id);
  try {
    const result = await fn(tx);
    await tables.updateTransaction({ transactionId: transaction.$id, commit: true });
    return result;
  } catch (e) {
    await tables.updateTransaction({ transactionId: transaction.$id, rollback: true }).catch(() => {
      /* best effort — the TTL also expires abandoned transactions */
    });
    throw e;
  }
}

export class Transaction {
  constructor(
    private tables: ReturnType<typeof createAdminClient>["tables"],
    private transactionId: string,
  ) {}

  create<T = TableRow>(tableId: string, rowId: string, data: Record<string, unknown>): Promise<T> {
    return this.tables
      .createRow({ databaseId: databaseId(), tableId, rowId, data, transactionId: this.transactionId })
      .then((r) => r as unknown as T);
  }

  createMany<T = TableRow>(tableId: string, rows: Record<string, unknown>[]): Promise<T[]> {
    return this.tables
      .createRows({ databaseId: databaseId(), tableId, rows, transactionId: this.transactionId })
      .then((r) => r.rows as unknown as T[]);
  }

  update<T = TableRow>(tableId: string, rowId: string, data: Record<string, unknown>): Promise<T> {
    return this.tables
      .updateRow({ databaseId: databaseId(), tableId, rowId, data, transactionId: this.transactionId })
      .then((r) => r as unknown as T);
  }

  upsert<T = TableRow>(tableId: string, rowId: string, data: Record<string, unknown>): Promise<T> {
    return this.tables
      .upsertRow({ databaseId: databaseId(), tableId, rowId, data, transactionId: this.transactionId })
      .then((r) => r as unknown as T);
  }

  delete(tableId: string, rowId: string): Promise<unknown> {
    return this.tables.deleteRow({ databaseId: databaseId(), tableId, rowId, transactionId: this.transactionId });
  }
}

export { ID, Query };
