/**
 * Cleanup: removes E2E test artifacts from the live Appwrite project —
 * the three test orders (with items/events/payments), the test admin user,
 * its profile row, and rate-limit buckets. Leaves the seeded catalogue
 * untouched. Run once after the E2E verification documented in PHASE-9.
 */
import { Client, TablesDB, Users, Query } from "node-appwrite";

const endpoint = process.env.APPWRITE_ENDPOINT!;
const projectId = process.env.APPWRITE_PROJECT_ID!;
const apiKey = process.env.APPWRITE_API_KEY!;
const DB = "sutarya";

const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);
const tables = new TablesDB(client);
const users = new Users(client);

async function main() {
  // 1. Delete test orders + their items, events, payments.
  const orderRows = (
    await tables.listRows({
      databaseId: DB,
      tableId: "orders",
      queries: [Query.equal("email", ["buyer@example.com", "racer@example.com"])],
    })
  ).rows;
  console.log(`test orders found: ${orderRows.length}`);
  for (const order of orderRows) {
    const items = (await tables.listRows({ databaseId: DB, tableId: "order_items", queries: [Query.equal("orderId", [order.$id])] })).rows;
    const events = (await tables.listRows({ databaseId: DB, tableId: "order_events", queries: [Query.equal("orderId", [order.$id])] })).rows;
    const payments = (await tables.listRows({ databaseId: DB, tableId: "payments", queries: [Query.equal("orderId", [order.$id])] })).rows;
    for (const r of [...items, ...events, ...payments]) {
      await tables.deleteRow({ databaseId: DB, tableId: r.$tableId, rowId: r.$id });
    }
    await tables.deleteRow({ databaseId: DB, tableId: "orders", rowId: order.$id });
    console.log(`  deleted ${order.orderNumber} (+${items.length} items, ${events.length} events, ${payments.length} payments)`);
  }

  // 2. Delete the test user + profile row.
  const testEmail = "test-owner@sutaryarugs.in";
  const profileRows = (await tables.listRows({ databaseId: DB, tableId: "profiles", queries: [Query.equal("email", [testEmail])] })).rows;
  for (const profile of profileRows) {
    await tables.deleteRow({ databaseId: DB, tableId: "profiles", rowId: profile.$id });
    console.log(`  deleted profile ${profile.$id}`);
  }
  try {
    const user = (await users.list({ queries: [Query.equal("email", [testEmail])] })).users[0];
    if (user) {
      await users.delete({ userId: user.$id });
      console.log(`  deleted auth user ${user.$id}`);
    }
  } catch (e) {
    console.log("  (user delete skipped:", e instanceof Error ? e.message : e, ")");
  }

  // 3. Clear rate-limit buckets (they expire anyway; cosmetic cleanup).
  const buckets = (await tables.listRows({ databaseId: DB, tableId: "rate_limit_buckets", queries: [Query.limit(100)] })).rows;
  for (const b of buckets) {
    await tables.deleteRow({ databaseId: DB, tableId: "rate_limit_buckets", rowId: b.$id }).catch(() => {});
  }
  console.log(`  cleared ${buckets.length} rate-limit buckets`);

  // 4. Restore the E2E variant stock to its seeded value (8).
  const variant = (await tables.listRows({ databaseId: DB, tableId: "product_variants", queries: [Query.equal("sku", ["SR-AARAMBHHAN-1"])] })).rows[0];
  if (variant && variant.stock !== 8) {
    await tables.updateRow({ databaseId: DB, tableId: "product_variants", rowId: variant.$id, data: { stock: 8 } });
    console.log("  stock restored to 8");
  } else {
    console.log(`  stock already correct (${variant?.stock})`);
  }

  console.log("\nCleanup complete — the live project holds only the seeded catalogue.");
}

main().catch((e) => {
  console.error("Cleanup failed:", e);
  process.exit(1);
});
