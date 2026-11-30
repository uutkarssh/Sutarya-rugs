/**
 * One-time migration: Razorpay → FamGateway payment schema on the LIVE
 * Appwrite database.
 *
 * Strategy: the payments/orders tables are pre-launch and were verified
 * EMPTY, so the cleanest migration is to drop both tables and let
 * `bun run appwrite:setup` recreate them from the (already updated) schema
 * definition — no drift between two copies of the schema.
 *
 *   payments : Razorpay columns → famOrderId / utr / senderName, status
 *              enum gains EXPIRED (drops AUTHORIZED), fam_order_idx index.
 *   orders   : paymentMethod enum ["RAZORPAY","COD"] → ["UPI","COD"].
 *
 * Safety: refuses to drop any table that still has rows.
 *
 * Run: bun run appwrite:migrate-famgateway && bun run appwrite:setup
 */

import { Client, TablesDB, Query } from "node-appwrite";

const ENDPOINT = process.env.APPWRITE_ENDPOINT;
const PROJECT = process.env.APPWRITE_PROJECT_ID;
const KEY = process.env.APPWRITE_API_KEY;
const DATABASE_ID = process.env.APPWRITE_DATABASE_ID || "sutarya";

if (!ENDPOINT || !PROJECT || !KEY) {
  console.error("Missing APPWRITE_ENDPOINT / APPWRITE_PROJECT_ID / APPWRITE_API_KEY. See .env.example.");
  process.exit(1);
}

const client = new Client().setEndpoint(ENDPOINT).setProject(PROJECT).setKey(KEY);
const tables = new TablesDB(client);

async function dropIfEmpty(tableId: string): Promise<void> {
  let total: number;
  try {
    const res = await tables.listRows({ databaseId: DATABASE_ID, tableId, queries: [Query.limit(1)] });
    total = res.total;
  } catch {
    console.log(`• ${tableId}: does not exist — nothing to do`);
    return;
  }
  if (total > 0) {
    console.error(`✗ ${tableId} has ${total} rows — refusing destructive migration.`);
    console.error("  Migrate the rows manually (map razorpayOrderId → famOrderId, RAZORPAY → UPI), then re-run.");
    process.exit(1);
  }
  await tables.deleteTable({ databaseId: DATABASE_ID, tableId });
  console.log(`✓ dropped empty ${tableId} table (will be recreated by appwrite:setup)`);
}

async function main() {
  console.log(`FamGateway schema migration on database "${DATABASE_ID}"…\n`);
  await dropIfEmpty("payments");
  await dropIfEmpty("orders");
  console.log("\nNext: bun run appwrite:setup   (recreates both tables with the FamGateway schema)");
}

main().catch((e) => {
  console.error("Migration failed:", e);
  process.exit(1);
});
