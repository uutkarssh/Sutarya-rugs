/* Verification script: print row counts and spot-check seeded data (Appwrite). */
import { Client, TablesDB, Query } from "node-appwrite";

import { SAMPLE_PRODUCTS } from "../src/lib/sample-data";
import { COLLECTION_SEEDS } from "../src/lib/constants";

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

async function count(tableId: string): Promise<number> {
  const res = await tables.listRows({ databaseId: DATABASE_ID, tableId, queries: [Query.limit(1)] });
  return res.total;
}

async function main() {
  const [collections, products, variants, images, pages, posts, settings] = await Promise.all([
    count("collections"),
    count("products"),
    count("product_variants"),
    count("product_images"),
    count("site_pages"),
    count("blog_posts"),
    count("site_settings"),
  ]);
  // Expectations computed from the seed source itself (no stale numbers).
  const expected = {
    collections: COLLECTION_SEEDS.length,
    products: SAMPLE_PRODUCTS.length,
    variants: SAMPLE_PRODUCTS.reduce((sum, p) => sum + p.variants.length, 0),
    images: SAMPLE_PRODUCTS.reduce((sum, p) => sum + p.images.length, 0),
    pages: 12,
    posts: 1,
    settings: 5,
  };
  console.log("collections:", collections, `(expect ${expected.collections})`);
  console.log("products:", products, `(expect ${expected.products})`);
  console.log("variants:", variants, `(expect ${expected.variants})`);
  console.log("images:", images, `(expect ${expected.images})`);
  console.log("pages:", pages, `(expect ${expected.pages})`);
  console.log("blog posts:", posts, `(expect ${expected.posts})`);
  console.log("settings:", settings, `(expect ${expected.settings})`);

  // Spot-check: every product has at least one variant and one image.
  const productRows = (await tables.listRows({ databaseId: DATABASE_ID, tableId: "products", queries: [Query.limit(1000)] })).rows;
  const variantRows = (await tables.listRows({ databaseId: DATABASE_ID, tableId: "product_variants", queries: [Query.limit(1000)] })).rows;
  const imageRows = (await tables.listRows({ databaseId: DATABASE_ID, tableId: "product_images", queries: [Query.limit(1000)] })).rows;
  const bad = productRows.filter(
    (p) =>
      !variantRows.some((v) => v.productId === p.$id) ||
      !imageRows.some((i) => i.productId === p.$id),
  );
  if (bad.length > 0) {
    console.error("FAIL: products missing variants or images:", bad.map((p) => p.slug).join(", "));
    process.exit(1);
  }
  console.log("\nSeed verification passed: every product has variants and images.");
  console.log("Reminder: all products are SAMPLE data — replace from the admin panel.");
}

main().catch((e) => {
  console.error("verify-seed failed:", e);
  process.exit(1);
});
