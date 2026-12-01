/**
 * Appwrite setup (replaces `prisma migrate`): creates the database, every
 * table, column, index and storage bucket this app needs — idempotently.
 * Safe to re-run at any time (existing structures are kept).
 *
 * Run: bun run appwrite:setup   (or: npx tsx scripts/appwrite-setup.ts)
 *
 * Requires: APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_API_KEY
 * (scopes: tables read/write, users read, storage read/write).
 */

import { Client, TablesDB, Storage, AppwriteException, TablesDBIndexType } from "node-appwrite";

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
const storage = new Storage(client);

// ---------------------------------------------------------------------------
// Schema definition (single source of truth — mirrors src/lib/appwrite/models.ts)
// ---------------------------------------------------------------------------

type ColumnDef =
  | { kind: "string"; key: string; size: number; required?: boolean; xdefault?: string | null; array?: boolean }
  | { kind: "text"; key: string; required?: boolean; xdefault?: string | null }
  | { kind: "email"; key: string; required?: boolean; xdefault?: string | null }
  | { kind: "integer"; key: string; required?: boolean; min?: number; max?: number; xdefault?: number | null }
  | { kind: "boolean"; key: string; required?: boolean; xdefault?: boolean | null }
  | { kind: "datetime"; key: string; required?: boolean; xdefault?: string | null }
  | { kind: "enum"; key: string; elements: string[]; required?: boolean; xdefault?: string | null };

type IndexDef = { key: string; type: "unique" | "key" | "fulltext"; columns: string[] };

type TableDef = { id: string; name: string; columns: ColumnDef[]; indexes: IndexDef[] };

const ROLE = ["CUSTOMER", "ADMIN"];
const GROUP = ["RUGS", "HANDICRAFTS"];
const WEAVE = ["HAND_KNOTTED", "HANDWOVEN", "HAND_TUFTED", "FLATWEAVE", "OTHER"];
const PAYMENT_METHOD = ["UPI", "COD"];
const PAYMENT_STATUS = ["PENDING", "PAID", "PARTIALLY_PAID", "FAILED", "REFUNDED"];
const ORDER_STATUS = [
  "PENDING_PAYMENT", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED",
  "CANCELLED", "RETURN_REQUESTED", "RETURNED",
];
const PAYMENT_RECORD_STATUS = ["CREATED", "CAPTURED", "FAILED", "EXPIRED", "REFUNDED"];
const COUPON_TYPE = ["PERCENT", "FLAT"];
const REVIEW_STATUS = ["PENDING", "APPROVED", "REJECTED"];
const ENQUIRY_TYPE = ["CUSTOM_ORDER", "WHOLESALE", "CONTACT"];
const ENQUIRY_STATUS = ["NEW", "IN_PROGRESS", "CLOSED"];

const SCHEMA: TableDef[] = [
  {
    id: "profiles",
    name: "Profiles",
    columns: [
      { kind: "email", key: "email", required: true },
      { kind: "string", key: "name", size: 100 },
      { kind: "string", key: "phone", size: 20 },
      { kind: "enum", key: "role", elements: ROLE, xdefault: "CUSTOMER" },
      { kind: "string", key: "defaultPincode", size: 6 },
    ],
    indexes: [{ key: "email_unique", type: "unique", columns: ["email"] }],
  },
  {
    id: "addresses",
    name: "Addresses",
    columns: [
      { kind: "string", key: "profileId", size: 64, required: true },
      { kind: "string", key: "name", size: 100, required: true },
      { kind: "string", key: "phone", size: 20, required: true },
      { kind: "string", key: "line1", size: 255, required: true },
      { kind: "string", key: "line2", size: 255 },
      { kind: "string", key: "city", size: 100, required: true },
      { kind: "string", key: "state", size: 100, required: true },
      { kind: "string", key: "pincode", size: 6, required: true },
      { kind: "string", key: "country", size: 100, xdefault: "India" },
      { kind: "boolean", key: "isDefault", xdefault: false },
    ],
    indexes: [{ key: "profile_idx", type: "key", columns: ["profileId"] }],
  },
  {
    id: "collections",
    name: "Collections",
    columns: [
      { kind: "string", key: "name", size: 120, required: true },
      { kind: "string", key: "slug", size: 120, required: true },
      { kind: "enum", key: "group", elements: GROUP, required: true },
      { kind: "text", key: "description" },
      { kind: "string", key: "imageUrl", size: 2048 },
      { kind: "integer", key: "sortOrder", xdefault: 0 },
      { kind: "boolean", key: "isActive", xdefault: true },
      { kind: "string", key: "seoTitle", size: 200 },
      { kind: "string", key: "seoDescription", size: 320 },
      { kind: "boolean", key: "seoNoindex", xdefault: false },
      { kind: "string", key: "ogImage", size: 2048 },
    ],
    indexes: [
      { key: "slug_unique", type: "unique", columns: ["slug"] },
      { key: "group_idx", type: "key", columns: ["group"] },
      { key: "sort_idx", type: "key", columns: ["sortOrder"] },
    ],
  },
  {
    id: "products",
    name: "Products",
    columns: [
      { kind: "string", key: "name", size: 200, required: true },
      { kind: "string", key: "slug", size: 200, required: true },
      { kind: "string", key: "collectionId", size: 64, required: true },
      { kind: "text", key: "shortDescription" },
      { kind: "text", key: "description" },
      { kind: "string", key: "material", size: 120 },
      { kind: "enum", key: "weaveType", elements: WEAVE, xdefault: "OTHER" },
      { kind: "string", key: "origin", size: 120 },
      { kind: "string", key: "colors", size: 60, array: true },
      { kind: "string", key: "tags", size: 60, array: true },
      { kind: "text", key: "careInstructions" },
      { kind: "integer", key: "weightGrams", min: 0, xdefault: 0 },
      { kind: "boolean", key: "isActive", xdefault: true },
      { kind: "boolean", key: "isFeatured", xdefault: false },
      { kind: "boolean", key: "isNew", xdefault: false },
      { kind: "string", key: "seoTitle", size: 200 },
      { kind: "string", key: "seoDescription", size: 320 },
      { kind: "boolean", key: "seoNoindex", xdefault: false },
      { kind: "string", key: "ogImage", size: 2048 },
      { kind: "datetime", key: "archivedAt" },
    ],
    indexes: [
      { key: "slug_unique", type: "unique", columns: ["slug"] },
      { key: "collection_idx", type: "key", columns: ["collectionId"] },
      { key: "active_idx", type: "key", columns: ["isActive"] },
    ],
  },
  {
    id: "product_variants",
    name: "Product variants",
    columns: [
      { kind: "string", key: "productId", size: 64, required: true },
      { kind: "string", key: "sku", size: 60, required: true },
      { kind: "string", key: "label", size: 100, required: true },
      { kind: "integer", key: "widthCm", min: 0, xdefault: 0 },
      { kind: "integer", key: "lengthCm", min: 0, xdefault: 0 },
      { kind: "integer", key: "pricePaise", min: 0, required: true },
      { kind: "integer", key: "compareAtPaise", min: 0 },
      { kind: "integer", key: "stock", min: 0, xdefault: 0 },
      { kind: "boolean", key: "isActive", xdefault: true },
    ],
    indexes: [
      { key: "sku_unique", type: "unique", columns: ["sku"] },
      { key: "product_idx", type: "key", columns: ["productId"] },
    ],
  },
  {
    id: "product_images",
    name: "Product images",
    columns: [
      { kind: "string", key: "productId", size: 64, required: true },
      { kind: "string", key: "url", size: 2048, required: true },
      { kind: "string", key: "alt", size: 300, xdefault: "" },
      { kind: "integer", key: "sortOrder", xdefault: 0 },
      { kind: "boolean", key: "isPrimary", xdefault: false },
    ],
    indexes: [
      { key: "product_sort_idx", type: "key", columns: ["productId", "sortOrder"] },
      { key: "primary_idx", type: "key", columns: ["isPrimary"] },
    ],
  },
  {
    id: "carts",
    name: "Carts (one per profile, row id = profile id)",
    columns: [{ kind: "string", key: "profileId", size: 64, required: true }],
    indexes: [{ key: "profile_idx", type: "key", columns: ["profileId"] }],
  },
  {
    id: "cart_items",
    name: "Cart items",
    columns: [
      { kind: "string", key: "cartId", size: 64, required: true },
      { kind: "string", key: "variantId", size: 64, required: true },
      { kind: "integer", key: "quantity", min: 1, max: 50, required: true },
    ],
    indexes: [
      { key: "cart_variant_unique", type: "unique", columns: ["cartId", "variantId"] },
      { key: "cart_idx", type: "key", columns: ["cartId"] },
    ],
  },
  {
    id: "wishlist_items",
    name: "Wishlist items",
    columns: [
      { kind: "string", key: "profileId", size: 64, required: true },
      { kind: "string", key: "productId", size: 64, required: true },
    ],
    indexes: [
      { key: "profile_product_unique", type: "unique", columns: ["profileId", "productId"] },
      { key: "profile_idx", type: "key", columns: ["profileId"] },
    ],
  },
  {
    id: "orders",
    name: "Orders",
    columns: [
      { kind: "string", key: "orderNumber", size: 20, required: true },
      { kind: "string", key: "profileId", size: 64 },
      { kind: "email", key: "email", required: true },
      { kind: "string", key: "phone", size: 20, required: true },
      { kind: "text", key: "shippingAddress", required: true }, // JSON snapshot
      { kind: "integer", key: "subtotalPaise", min: 0, required: true },
      { kind: "integer", key: "shippingPaise", min: 0, required: true },
      { kind: "integer", key: "discountPaise", min: 0, xdefault: 0 },
      { kind: "integer", key: "totalPaise", min: 0, required: true },
      { kind: "enum", key: "paymentMethod", elements: PAYMENT_METHOD, required: true },
      { kind: "enum", key: "paymentStatus", elements: PAYMENT_STATUS, xdefault: "PENDING" },
      { kind: "enum", key: "status", elements: ORDER_STATUS, xdefault: "PENDING_PAYMENT" },
      { kind: "string", key: "couponCode", size: 40 },
      { kind: "string", key: "trackingNumber", size: 80 },
      { kind: "string", key: "courierName", size: 80 },
      { kind: "text", key: "notes" },
      { kind: "integer", key: "advancePaise", min: 0 },
      { kind: "integer", key: "balanceDuePaise", min: 0 },
      { kind: "datetime", key: "reservationExpiresAt" },
      { kind: "datetime", key: "stockReleasedAt" },
    ],
    indexes: [
      { key: "order_number_unique", type: "unique", columns: ["orderNumber"] },
      { key: "profile_idx", type: "key", columns: ["profileId"] },
      { key: "status_idx", type: "key", columns: ["status"] },
      { key: "payment_status_idx", type: "key", columns: ["paymentStatus"] },
      { key: "email_idx", type: "key", columns: ["email"] },
      { key: "coupon_idx", type: "key", columns: ["couponCode"] },
    ],
  },
  {
    id: "order_items",
    name: "Order items (purchase snapshot)",
    columns: [
      { kind: "string", key: "orderId", size: 64, required: true },
      { kind: "string", key: "variantId", size: 64 },
      { kind: "string", key: "productName", size: 200, required: true },
      { kind: "string", key: "variantLabel", size: 100, required: true },
      { kind: "string", key: "imageUrl", size: 2048 },
      { kind: "integer", key: "unitPricePaise", min: 0, required: true },
      { kind: "integer", key: "quantity", min: 1, max: 50, required: true },
    ],
    indexes: [
      { key: "order_idx", type: "key", columns: ["orderId"] },
      { key: "variant_idx", type: "key", columns: ["variantId"] },
    ],
  },
  {
    id: "payments",
    name: "FamGateway UPI payment records",
    columns: [
      { kind: "string", key: "orderId", size: 64, required: true },
      { kind: "string", key: "famOrderId", size: 40 },
      { kind: "string", key: "utr", size: 40 },
      { kind: "string", key: "senderName", size: 120 },
      { kind: "integer", key: "amountPaise", min: 0, required: true },
      { kind: "enum", key: "status", elements: PAYMENT_RECORD_STATUS, xdefault: "CREATED" },
      { kind: "text", key: "rawPayload" }, // JSON snapshot
    ],
    indexes: [
      { key: "order_idx", type: "key", columns: ["orderId"] },
      { key: "fam_order_idx", type: "key", columns: ["famOrderId"] },
    ],
  },
  {
    id: "order_events",
    name: "Order status timeline",
    columns: [
      { kind: "string", key: "orderId", size: 64, required: true },
      { kind: "enum", key: "status", elements: ORDER_STATUS, required: true },
      { kind: "string", key: "note", size: 300 },
      { kind: "string", key: "createdByAdminId", size: 64 },
    ],
    indexes: [{ key: "order_idx", type: "key", columns: ["orderId"] }],
  },
  {
    id: "reviews",
    name: "Reviews (moderated)",
    columns: [
      { kind: "string", key: "productId", size: 64, required: true },
      { kind: "string", key: "profileId", size: 64, required: true },
      { kind: "integer", key: "rating", min: 1, max: 5, required: true },
      { kind: "string", key: "title", size: 120 },
      { kind: "text", key: "body" },
      { kind: "string", key: "photos", size: 2048, array: true },
      { kind: "enum", key: "status", elements: REVIEW_STATUS, xdefault: "PENDING" },
    ],
    indexes: [
      { key: "profile_product_unique", type: "unique", columns: ["profileId", "productId"] },
      { key: "product_idx", type: "key", columns: ["productId"] },
      { key: "status_idx", type: "key", columns: ["status"] },
    ],
  },
  {
    id: "coupons",
    name: "Coupons",
    columns: [
      { kind: "string", key: "code", size: 40, required: true },
      { kind: "enum", key: "type", elements: COUPON_TYPE, required: true },
      { kind: "integer", key: "value", min: 0, required: true }, // PERCENT: 1..100, FLAT: paise
      { kind: "integer", key: "minOrderPaise", min: 0, xdefault: 0 },
      { kind: "integer", key: "maxDiscountPaise", min: 0 },
      { kind: "integer", key: "usageLimit", min: 1 },
      { kind: "integer", key: "usedCount", min: 0, xdefault: 0 },
      { kind: "datetime", key: "startsAt" },
      { kind: "datetime", key: "expiresAt" },
      { kind: "boolean", key: "isActive", xdefault: true },
    ],
    indexes: [
      { key: "code_unique", type: "unique", columns: ["code"] },
      { key: "active_idx", type: "key", columns: ["isActive"] },
    ],
  },
  {
    id: "enquiries",
    name: "Enquiries (custom / wholesale / contact)",
    columns: [
      { kind: "enum", key: "type", elements: ENQUIRY_TYPE, required: true },
      { kind: "string", key: "name", size: 100, required: true },
      { kind: "email", key: "email", required: true },
      { kind: "string", key: "phone", size: 20 },
      { kind: "text", key: "message", required: true },
      { kind: "string", key: "desiredSize", size: 120 },
      { kind: "string", key: "attachments", size: 2048, array: true },
      { kind: "enum", key: "status", elements: ENQUIRY_STATUS, xdefault: "NEW" },
    ],
    indexes: [
      { key: "status_idx", type: "key", columns: ["status"] },
      { key: "type_idx", type: "key", columns: ["type"] },
    ],
  },
  {
    id: "blog_posts",
    name: "Blog posts",
    columns: [
      { kind: "string", key: "title", size: 200, required: true },
      { kind: "string", key: "slug", size: 120, required: true },
      { kind: "string", key: "excerpt", size: 400 },
      { kind: "text", key: "body", required: true },
      { kind: "string", key: "coverImage", size: 2048 },
      { kind: "boolean", key: "published", xdefault: false },
      { kind: "string", key: "seoTitle", size: 200 },
      { kind: "string", key: "seoDescription", size: 320 },
      { kind: "boolean", key: "seoNoindex", xdefault: false },
      { kind: "string", key: "ogImage", size: 2048 },
      { kind: "datetime", key: "publishedAt" },
    ],
    indexes: [
      { key: "slug_unique", type: "unique", columns: ["slug"] },
      { key: "published_idx", type: "key", columns: ["published"] },
    ],
  },
  {
    id: "site_pages",
    name: "Content pages",
    columns: [
      { kind: "string", key: "title", size: 200, required: true },
      { kind: "string", key: "slug", size: 120, required: true },
      { kind: "text", key: "body", required: true },
      { kind: "string", key: "seoTitle", size: 200 },
      { kind: "string", key: "seoDescription", size: 320 },
      { kind: "boolean", key: "seoNoindex", xdefault: false },
      { kind: "string", key: "ogImage", size: 2048 },
      { kind: "boolean", key: "published", xdefault: true },
    ],
    indexes: [
      { key: "slug_unique", type: "unique", columns: ["slug"] },
      { key: "published_idx", type: "key", columns: ["published"] },
    ],
  },
  {
    id: "site_settings",
    name: "Store settings (row id = settings key; value = JSON text)",
    columns: [{ kind: "text", key: "value", required: true }],
    indexes: [],
  },
  {
    id: "audit_logs",
    name: "Audit log",
    columns: [
      { kind: "string", key: "actorProfileId", size: 64 },
      { kind: "string", key: "action", size: 100, required: true },
      { kind: "string", key: "entityType", size: 60, required: true },
      { kind: "string", key: "entityId", size: 120, required: true },
      { kind: "text", key: "diff" }, // JSON snapshot
    ],
    indexes: [
      { key: "entity_idx", type: "key", columns: ["entityType", "entityId"] },
      { key: "actor_idx", type: "key", columns: ["actorProfileId"] },
    ],
  },
  {
    id: "rate_limit_buckets",
    name: "Rate limit buckets (row id = key:windowStart)",
    columns: [
      { kind: "string", key: "key", size: 200, required: true },
      { kind: "datetime", key: "windowStart", required: true },
      { kind: "integer", key: "count", min: 0, xdefault: 1 },
      { kind: "datetime", key: "expiresAt", required: true },
    ],
    indexes: [{ key: "expires_idx", type: "key", columns: ["expiresAt"] }],
  },
  {
    id: "slug_redirects",
    name: "Slug redirects",
    columns: [
      { kind: "string", key: "fromSlug", size: 200, required: true },
      { kind: "string", key: "entityType", size: 20, required: true },
      { kind: "string", key: "toSlug", size: 200, required: true },
    ],
    indexes: [{ key: "from_entity_idx", type: "key", columns: ["fromSlug", "entityType"] }],
  },
];

// ---------------------------------------------------------------------------
// Idempotent helpers
// ---------------------------------------------------------------------------

function alreadyExists(e: unknown): boolean {
  return e instanceof AppwriteException && (e.type === "already_exists" || e.type === "table_already_exists" || e.code === 409);
}

async function ensureDatabase() {
  try {
    await tables.get({ databaseId: DATABASE_ID });
    console.log(`• database "${DATABASE_ID}" exists`);
    return;
  } catch {
    /* not found — create below */
  }
  try {
    await tables.create({ databaseId: DATABASE_ID, name: "Sutarya Rugs" });
    console.log(`✓ database "${DATABASE_ID}" created`);
  } catch (e) {
    // A same-id create on the free plan can surface as a plan-limit 403
    // when the database actually exists — re-check before failing.
    try {
      await tables.get({ databaseId: DATABASE_ID });
      console.log(`• database "${DATABASE_ID}" exists`);
      return;
    } catch {
      throw e;
    }
  }
}

async function ensureTable(def: TableDef) {
  let tableExists = false;
  try {
    await tables.getTable({ databaseId: DATABASE_ID, tableId: def.id });
    tableExists = true;
  } catch {
    /* not found — create below */
  }
  if (!tableExists) {
    try {
      await tables.createTable({ databaseId: DATABASE_ID, tableId: def.id, name: def.name, enabled: true });
      console.log(`✓ table ${def.id} created`);
    } catch (e) {
      if (alreadyExists(e)) {
        console.log(`• table ${def.id} exists`);
      } else {
        throw e;
      }
    }
  } else {
    console.log(`• table ${def.id} exists`);
  }

  // Columns
  const existingCols = (await tables.listColumns({ databaseId: DATABASE_ID, tableId: def.id })).columns.map((c) => c.key);
  for (const col of def.columns) {
    if (existingCols.includes(col.key)) continue;
    const base = { databaseId: DATABASE_ID, tableId: def.id, key: col.key, required: col.required ?? false };
    try {
      switch (col.kind) {
        case "string":
          await tables.createStringColumn({ ...base, size: col.size, xdefault: col.xdefault ?? null, array: col.array ?? false });
          break;
        case "text":
          await tables.createTextColumn({ ...base, xdefault: col.xdefault ?? null });
          break;
        case "email":
          await tables.createEmailColumn({ ...base, xdefault: col.xdefault ?? null });
          break;
        case "integer":
          await tables.createIntegerColumn({ ...base, min: col.min ?? null, max: col.max ?? null, xdefault: col.xdefault ?? null });
          break;
        case "boolean":
          await tables.createBooleanColumn({ ...base, xdefault: col.xdefault ?? null });
          break;
        case "datetime":
          await tables.createDatetimeColumn({ ...base, xdefault: col.xdefault ?? null });
          break;
        case "enum":
          await tables.createEnumColumn({ ...base, elements: col.elements, xdefault: col.xdefault ?? null });
          break;
      }
      console.log(`  ✓ column ${def.id}.${col.key}`);
    } catch (e) {
      if (alreadyExists(e)) continue;
      throw e;
    }
  }

  // Wait for columns to become available before creating indexes.
  for (let i = 0; i < 120; i++) {
    const cols = (await tables.listColumns({ databaseId: DATABASE_ID, tableId: def.id })).columns;
    if (cols.every((c) => c.status === "available")) break;
    await new Promise((r) => setTimeout(r, 500));
    if (i === 119) throw new Error(`columns of ${def.id} never became available`);
  }

  // Indexes
  const existingIdx = (await tables.listIndexes({ databaseId: DATABASE_ID, tableId: def.id })).indexes.map((x) => x.key);
  for (const idx of def.indexes) {
    if (existingIdx.includes(idx.key)) continue;
    try {
      await tables.createIndex({
        databaseId: DATABASE_ID,
        tableId: def.id,
        key: idx.key,
        type: idx.type === "unique" ? TablesDBIndexType.Unique : idx.type === "fulltext" ? TablesDBIndexType.Fulltext : TablesDBIndexType.Key,
        columns: idx.columns,
      });
      console.log(`  ✓ index ${def.id}.${idx.key}`);
    } catch (e) {
      if (alreadyExists(e)) continue;
      throw e;
    }
  }
}

async function ensureBuckets() {
  // The Appwrite free plan allows ONE bucket: `files` uses file-level
  // security — product images get per-file public read, enquiry attachments
  // stay private (streamed via /api/files/enquiries/[fileId]).
  try {
    const existing = await storage.getBucket({ bucketId: "files" });
    if (existing.fileSecurity === false) {
      await storage.updateBucket({
        bucketId: "files",
        name: "Store files (products public, enquiries private)",
        permissions: [],
        fileSecurity: true,
        enabled: true,
        allowedFileExtensions: ["jpg", "jpeg", "png", "webp"],
        maximumFileSize: 5242880,
      });
      console.log("↑ bucket files: fileSecurity enabled");
    } else {
      console.log("• bucket files exists (file security on)");
    }
    return;
  } catch {
    /* not found — create below */
  }
  try {
    await storage.createBucket({
      bucketId: "files",
      name: "Store files (products public, enquiries private)",
      permissions: [],
      fileSecurity: true,
      enabled: true,
      allowedFileExtensions: ["jpg", "jpeg", "png", "webp"],
      maximumFileSize: 5242880,
    });
    console.log("✓ bucket files created (file-level security)");
  } catch (e) {
    if (alreadyExists(e)) {
      console.log("• bucket files exists");
    } else {
      throw e;
    }
  }
}

async function main() {
  console.log(`Appwrite setup → ${ENDPOINT} (project ${PROJECT}, database "${DATABASE_ID}")\n`);
  await ensureDatabase();
  for (const def of SCHEMA) {
    await ensureTable(def);
  }
  await ensureBuckets();

  // Wait until every index is available before exiting (rows can then be written).
  for (const def of SCHEMA) {
    for (let i = 0; i < 120; i++) {
      const idx = (await tables.listIndexes({ databaseId: DATABASE_ID, tableId: def.id })).indexes;
      if (idx.every((x) => x.status === "available")) break;
      await new Promise((r) => setTimeout(r, 500));
      if (i === 119) throw new Error(`indexes of ${def.id} never became available`);
    }
  }

  console.log("\nSetup complete. Next: bun run appwrite:seed  (sample catalogue)");
}

main().catch((e) => {
  console.error("Setup failed:", e instanceof AppwriteException ? `${e.code} ${e.type} ${e.message}` : e);
  process.exit(1);
});
