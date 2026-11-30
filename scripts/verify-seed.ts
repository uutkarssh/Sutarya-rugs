/* Verification script: print row counts and spot-check seeded data. */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const [collections, products, variants, images, pages, posts, settings] = await Promise.all([
    db.collection.count(),
    db.product.count(),
    db.productVariant.count(),
    db.productImage.count(),
    db.sitePage.count(),
    db.blogPost.count(),
    db.siteSetting.count(),
  ]);
  console.log("collections:", collections, "(expect 9)");
  console.log("products:", products, "(expect 27)");
  console.log("variants:", variants, "(expect 61)");
  console.log("images:", images, "(expect 81)");
  console.log("pages:", pages, "(expect 12)");
  console.log("posts:", posts, "(expect 1)");
  console.log("settings:", settings, "(expect 5)");

  const oos = await db.productVariant.count({ where: { stock: 0 } });
  console.log("variants with stock 0:", oos, "(expect 4)");
  const priced = await db.productVariant.findMany({ orderBy: { pricePaise: "asc" }, take: 3 });
  console.log("cheapest variants:", priced.map((v) => `${v.sku}=${v.pricePaise}`).join(", "));
  const sh = await db.siteSetting.findUnique({ where: { key: "shipping" } });
  console.log("shipping setting:", JSON.stringify(sh?.value));
}

main().finally(() => db.$disconnect());
