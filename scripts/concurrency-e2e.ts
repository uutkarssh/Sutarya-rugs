/**
 * Live concurrency test (the Phase 5 spec's "two buyers of the last unit"):
 * sets a variant's stock to 1, fires two parallel checkouts for that unit,
 * and proves EXACTLY ONE can succeed (no overselling) thanks to Appwrite's
 * atomic Operator.decrement floor + optimistic transaction conflicts.
 */
import { Client, TablesDB, Operator, Query } from "node-appwrite";

const endpoint = process.env.APPWRITE_ENDPOINT!;
const projectId = process.env.APPWRITE_PROJECT_ID!;
const apiKey = process.env.APPWRITE_API_KEY!;

const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);
const tables = new TablesDB(client);
const DB = "sutarya";

const basePayload = (sku: string) => ({
  lines: [{ sku, quantity: 1 }],
  email: "racer@example.com",
  phone: "9876543210",
  address: {
    name: "Concurrent Buyer",
    phone: "9876543210",
    line1: "1 Loom Street",
    line2: "",
    city: "Bhadohi",
    state: "Uttar Pradesh",
    pincode: "221401",
  },
  paymentMethod: "COD",
  notes: "Concurrency test order (delete me)",
});

async function getVariant(sku: string) {
  const res = await tables.listRows({ databaseId: DB, tableId: "product_variants", queries: [Query.equal("sku", [sku])] });
  if (res.rows.length === 0) throw new Error("variant not found");
  return res.rows[0];
}

async function checkout(sku: string): Promise<{ status: number; ok: boolean; body: Record<string, unknown> }> {
  const res = await fetch("http://localhost:3000/api/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(basePayload(sku)),
  });
  const body = (await res.json()) as Record<string, unknown>;
  return { status: res.status, ok: res.ok && body.ok === true, body };
}

async function main() {
  const sku = process.argv[2];
  if (!sku) throw new Error("usage: tsx scripts/concurrency-e2e.ts <sku>");

  // Force stock to exactly 1 (the last unit).
  const variant = await getVariant(sku);
  await tables.updateRow({ databaseId: DB, tableId: "product_variants", rowId: variant.$id, data: { stock: 1 } });
  console.log(`stock forced to 1 for ${sku} (${variant.$id})`);

  // Two buyers race for the same unit at the same instant.
  const [a, b] = await Promise.all([checkout(sku), checkout(sku)]);
  console.log("buyer A:", a.status, JSON.stringify(a.body));
  console.log("buyer B:", b.status, JSON.stringify(b.body));

  const after = await getVariant(sku);
  console.log("stock after race:", after.stock);

  const successes = [a, b].filter((r) => r.ok).length;
  if (successes === 1 && after.stock === 0) {
    console.log("PASS: exactly one buyer won the last unit — no overselling");
  } else {
    console.error(`FAIL: ${successes} succeeded, stock=${after.stock} (expected exactly 1 success, stock 0)`);
    process.exit(1);
  }

  // Restore stock for the next test run.
  await tables.updateRow({ databaseId: DB, tableId: "product_variants", rowId: variant.$id, data: { stock: Operator.increment(8) } });
  console.log("stock restored to 8");
}

main().catch((e) => {
  console.error("Concurrency test failed:", e);
  process.exit(1);
});
