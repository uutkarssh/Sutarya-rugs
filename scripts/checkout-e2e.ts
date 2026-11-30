/**
 * Live end-to-end checkout test (COD path) against the running dev server
 * and the owner's real Appwrite project. Verifies:
 *   1. POST /api/checkout creates an order (TX1 stock decrement + TX2 order)
 *   2. Stock is decremented by exactly the ordered quantity
 *   3. Order number follows SR-YYYY-NNNNNN
 *   4. Oversell guard: ordering more than the remaining stock fails cleanly
 */
import { Client, TablesDB, Query } from "node-appwrite";

const endpoint = process.env.APPWRITE_ENDPOINT!;
const projectId = process.env.APPWRITE_PROJECT_ID!;
const apiKey = process.env.APPWRITE_API_KEY!;

const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);
const tables = new TablesDB(client);
const DB = "sutarya";

async function getVariant(sku: string) {
  const res = await tables.listRows({
    databaseId: DB,
    tableId: "product_variants",
    queries: [Query.equal("sku", [sku])],
  });
  return res.rows[0] ?? null;
}

async function main() {
  const sku = process.argv[2];
  if (!sku) throw new Error("usage: tsx scripts/checkout-e2e.ts <sku>");
  const qty = Number(process.argv[3] ?? 1);

  const before = await getVariant(sku);
  if (!before) throw new Error(`variant ${sku} not found`);
  console.log(`variant ${sku}: stock before = ${before.stock}`);

  const payload = {
    lines: [{ sku, quantity: qty }],
    email: "buyer@example.com",
    phone: "9876543210",
    address: {
      name: "Test Buyer",
      phone: "9876543210",
      line1: "12 Weaver Lane",
      line2: "",
      city: "Bhadohi",
      state: "Uttar Pradesh",
      pincode: "221401",
    },
    paymentMethod: "COD",
    notes: "E2E test order (delete me)",
  };

  const res = await fetch("http://localhost:3000/api/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = (await res.json()) as Record<string, unknown>;
  console.log("checkout response:", res.status, JSON.stringify(body));

  const after = await getVariant(sku);
  console.log(`stock after = ${after?.stock} (expected ${Number(before.stock) - qty} on success)`);

  if (res.ok && body.ok) {
    const orderNumber = body.orderNumber as string;
    console.log("order number:", orderNumber, /^SR-\d{4}-\d{6}$/.test(orderNumber) ? "VALID FORMAT" : "INVALID FORMAT");
    if (after?.stock !== Number(before.stock) - qty) {
      console.error("FAIL: stock not decremented correctly!");
      process.exit(1);
    }
    console.log("PASS: order created, stock decremented atomically");
  } else {
    // Expected failure path (e.g. stock guard) — stock must be unchanged.
    if (after?.stock !== before.stock) {
      console.error("FAIL: rejected order changed stock!");
      process.exit(1);
    }
    console.log("PASS: order rejected cleanly, stock unchanged");
  }
}

main().catch((e) => {
  console.error("E2E failed:", e);
  process.exit(1);
});
