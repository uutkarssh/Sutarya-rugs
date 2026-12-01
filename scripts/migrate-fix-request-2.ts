/**
 * Migration for Fix request 2 (Appwrite TablesDB).
 *
 * Idempotent — safe to re-run. Adds:
 *   orders:          advancePaise, balanceDuePaise, reservationExpiresAt,
 *                    stockReleasedAt + paymentStatus enum += PARTIALLY_PAID
 *   profiles:        defaultPincode
 *   products:        seoNoindex, ogImage
 *   collections:     seoTitle, seoDescription, seoNoindex, ogImage
 *   blog_posts:      seoNoindex, ogImage
 *   site_pages:      seoNoindex, ogImage
 *   slug_redirects:  new table (permanent redirects for changed slugs)
 *   settings:        cod row gains advancePercent / refundPolicyText /
 *                    serviceablePincodes (existing values preserved)
 *
 * Run: bun run scripts/migrate-fix-request-2.ts
 */
import { Client, TablesDB, AppwriteException, TablesDBIndexType, type Models } from "node-appwrite";

const ENDPOINT = process.env.APPWRITE_ENDPOINT;
const PROJECT = process.env.APPWRITE_PROJECT_ID;
const KEY = process.env.APPWRITE_API_KEY;
const DATABASE_ID = process.env.APPWRITE_DATABASE_ID || "sutarya";

if (!ENDPOINT || !PROJECT || !KEY) {
  console.error("Missing APPWRITE_ENDPOINT / APPWRITE_PROJECT_ID / APPWRITE_API_KEY.");
  process.exit(1);
}

const client = new Client().setEndpoint(ENDPOINT).setProject(PROJECT).setKey(KEY);
const tables = new TablesDB(client);

type Column = Models.ColumnList["columns"][number];

async function getColumns(tableId: string): Promise<Map<string, Column>> {
  const res = await tables.listColumns({ databaseId: DATABASE_ID, tableId });
  return new Map(res.columns.map((c) => [c.key, c]));
}

async function waitForAvailable(tableId: string, key: string): Promise<void> {
  for (let i = 0; i < 30; i++) {
    try {
      const col = await tables.getColumn({ databaseId: DATABASE_ID, tableId, key });
      if (col.status === "available") return;
    } catch {
      /* column may not be listed yet */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Column ${tableId}.${key} did not become available in time.`);
}

async function ensureColumn(tableId: string, create: () => Promise<unknown>): Promise<void> {
  // The creator throws when the column exists; caller checks existence first.
  await create();
  console.log(`  + ${tableId}: column scheduled`);
}

async function main() {
  console.log("== Fix request 2 migration ==");

  // ---------- orders ----------
  {
    const cols = await getColumns("orders");
    if (!cols.has("advancePaise")) {
      await ensureColumn("orders", () =>
        tables.createIntegerColumn({ databaseId: DATABASE_ID, tableId: "orders", key: "advancePaise", required: false, min: 0 }));
    } else console.log("  orders.advancePaise exists");
    if (!cols.has("balanceDuePaise")) {
      await ensureColumn("orders", () =>
        tables.createIntegerColumn({ databaseId: DATABASE_ID, tableId: "orders", key: "balanceDuePaise", required: false, min: 0 }));
    } else console.log("  orders.balanceDuePaise exists");
    if (!cols.has("reservationExpiresAt")) {
      await ensureColumn("orders", () =>
        tables.createDatetimeColumn({ databaseId: DATABASE_ID, tableId: "orders", key: "reservationExpiresAt", required: false }));
    } else console.log("  orders.reservationExpiresAt exists");
    if (!cols.has("stockReleasedAt")) {
      await ensureColumn("orders", () =>
        tables.createDatetimeColumn({ databaseId: DATABASE_ID, tableId: "orders", key: "stockReleasedAt", required: false }));
    } else console.log("  orders.stockReleasedAt exists");

    const payCol = cols.get("paymentStatus");
    let elements = (payCol as unknown as { elements?: string[] } | undefined)?.elements ?? [];
    // NOTE: Appwrite's updateEnumColumn is applied ASYNCHRONOUSLY and one
    // application attempt was observed to silently not propagate to the row
    // validator (metadata showed the new value, writes still rejected). This
    // loop updates + VERIFIES with a real row write, retrying until the
    // validator accepts PARTIALLY_PAID.
    for (let attempt = 0; attempt < 3; attempt++) {
      const testRowId = "enumverify0000000000000000000";
      try {
        await tables.createRow({
          databaseId: DATABASE_ID,
          tableId: "orders",
          rowId: testRowId,
          data: { orderNumber: "SR-TEST-ENUM", email: "t@t.co", phone: "9999999999", shippingAddress: "{}", subtotalPaise: 0, shippingPaise: 0, totalPaise: 0, paymentMethod: "UPI", paymentStatus: "PARTIALLY_PAID", status: "PENDING_PAYMENT" },
        });
        await tables.deleteRow({ databaseId: DATABASE_ID, tableId: "orders", rowId: testRowId });
        console.log("  orders.paymentStatus accepts PARTIALLY_PAID (verified by write)");
        break;
      } catch {
        console.log(`  orders.paymentStatus: applying enum update (attempt ${attempt + 1})…`);
        const fresh = await tables.getColumn({ databaseId: DATABASE_ID, tableId: "orders", key: "paymentStatus" });
        elements = (fresh as unknown as { elements: string[] }).elements;
        if (!elements.includes("PARTIALLY_PAID")) elements = [...elements, "PARTIALLY_PAID"];
        await tables.updateEnumColumn({
          databaseId: DATABASE_ID,
          tableId: "orders",
          key: "paymentStatus",
          elements,
          required: false,
          xdefault: "PENDING",
        });
        await new Promise((r) => setTimeout(r, 20000));
      }
    }
  }

  // ---------- simple boolean/string additions ----------
  const additions: { table: string; make: () => Promise<unknown> }[] = [];
  {
    const p = await getColumns("profiles");
    if (!p.has("defaultPincode")) {
      additions.push({
        table: "profiles",
        make: () => tables.createStringColumn({ databaseId: DATABASE_ID, tableId: "profiles", key: "defaultPincode", required: false, size: 6 }),
      });
    }
  }
  {
    const t = await getColumns("products");
    if (!t.has("seoNoindex")) {
      additions.push({
        table: "products",
        make: () => tables.createBooleanColumn({ databaseId: DATABASE_ID, tableId: "products", key: "seoNoindex", required: false, xdefault: false }),
      });
    }
    if (!t.has("ogImage")) {
      additions.push({
        table: "products",
        make: () => tables.createStringColumn({ databaseId: DATABASE_ID, tableId: "products", key: "ogImage", required: false, size: 2048 }),
      });
    }
  }
  {
    const t = await getColumns("collections");
    for (const [key, make] of [
      ["seoTitle", () => tables.createStringColumn({ databaseId: DATABASE_ID, tableId: "collections", key: "seoTitle", required: false, size: 200 })],
      ["seoDescription", () => tables.createStringColumn({ databaseId: DATABASE_ID, tableId: "collections", key: "seoDescription", required: false, size: 320 })],
      ["seoNoindex", () => tables.createBooleanColumn({ databaseId: DATABASE_ID, tableId: "collections", key: "seoNoindex", required: false, xdefault: false })],
      ["ogImage", () => tables.createStringColumn({ databaseId: DATABASE_ID, tableId: "collections", key: "ogImage", required: false, size: 2048 })],
    ] as const) {
      if (!t.has(key)) additions.push({ table: "collections", make });
    }
  }
  for (const tableId of ["blog_posts", "site_pages"]) {
    const t = await getColumns(tableId);
    if (!t.has("seoNoindex")) {
      additions.push({
        table: tableId,
        make: () => tables.createBooleanColumn({ databaseId: DATABASE_ID, tableId, key: "seoNoindex", required: false, xdefault: false }),
      });
    }
    if (!t.has("ogImage")) {
      additions.push({
        table: tableId,
        make: () => tables.createStringColumn({ databaseId: DATABASE_ID, tableId, key: "ogImage", required: false, size: 2048 }),
      });
    }
  }
  for (const a of additions) {
    await a.make();
    console.log(`  + ${a.table}: column scheduled`);
  }

  // ---------- slug_redirects table ----------
  try {
    await tables.getTable({ databaseId: DATABASE_ID, tableId: "slug_redirects" });
    console.log("  slug_redirects table exists");
  } catch (e) {
    if (e instanceof AppwriteException && e.code === 404) {
      await tables.createTable({ databaseId: DATABASE_ID, tableId: "slug_redirects", name: "Slug redirects" });
      console.log("  + slug_redirects table created");
      await tables.createStringColumn({ databaseId: DATABASE_ID, tableId: "slug_redirects", key: "fromSlug", required: true, size: 200 });
      await tables.createStringColumn({ databaseId: DATABASE_ID, tableId: "slug_redirects", key: "entityType", required: true, size: 20 });
      await tables.createStringColumn({ databaseId: DATABASE_ID, tableId: "slug_redirects", key: "toSlug", required: true, size: 200 });
      console.log("  + slug_redirects columns scheduled");
    } else {
      throw e;
    }
  }
  {
    const idx = await tables.listIndexes({ databaseId: DATABASE_ID, tableId: "slug_redirects" });
    if (!idx.indexes.some((i) => i.key === "from_entity_idx")) {
      await tables.createIndex({ databaseId: DATABASE_ID, tableId: "slug_redirects", key: "from_entity_idx", type: TablesDBIndexType.Key, columns: ["fromSlug", "entityType"] });
      console.log("  + slug_redirects.from_entity_idx scheduled");
    }
  }

  // Wait for every async column/index to become available before writes.
  await waitForAvailable("orders", "paymentStatus");
  await waitForAvailable("orders", "advancePaise");
  await waitForAvailable("orders", "balanceDuePaise");
  await waitForAvailable("orders", "reservationExpiresAt");
  await waitForAvailable("orders", "stockReleasedAt");
  for (const tableId of ["profiles", "products", "collections", "blog_posts", "site_pages", "slug_redirects"]) {
    const cols = await tables.listColumns({ databaseId: DATABASE_ID, tableId });
    for (const c of cols.columns) {
      if (c.status !== "available") await waitForAvailable(tableId, c.key);
    }
  }
  console.log("  all columns available");

  // ---------- settings: extend the cod row ----------
  const DEFAULT_REFUND_POLICY =
    "Cancel before dispatch and 100% of your advance is refunded to the original UPI account within 7 working days. After dispatch, the balance amount is refunded per our return policy.";
  try {
    const row = await tables.getRow({ databaseId: DATABASE_ID, tableId: "site_settings", rowId: "cod" });
    const current = typeof row.value === "string" ? JSON.parse(row.value) : row.value;
    const next = {
      enabled: current?.enabled ?? true,
      maxOrderPaise: current?.maxOrderPaise ?? 5000000,
      advancePercent: current?.advancePercent ?? 40,
      refundPolicyText: current?.refundPolicyText ?? DEFAULT_REFUND_POLICY,
      serviceablePincodes: Array.isArray(current?.serviceablePincodes) ? current.serviceablePincodes : [],
    };
    await tables.updateRow({
      databaseId: DATABASE_ID,
      tableId: "site_settings",
      rowId: "cod",
      data: { value: JSON.stringify(next) },
    });
    console.log("  settings.cod updated:", JSON.stringify(next));
  } catch (e) {
    if (e instanceof AppwriteException && e.code === 404) {
      await tables.createRow({
        databaseId: DATABASE_ID,
        tableId: "site_settings",
        rowId: "cod",
        data: {
          value: JSON.stringify({
            enabled: true,
            maxOrderPaise: 5000000,
            advancePercent: 40,
            refundPolicyText: DEFAULT_REFUND_POLICY,
            serviceablePincodes: [],
          }),
        },
      });
      console.log("  + settings.cod created (defaults)");
    } else {
      throw e;
    }
  }

  console.log("== Migration complete ==");
}

main().catch((e) => {
  console.error("MIGRATION FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
