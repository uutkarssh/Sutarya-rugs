/**
 * Seed script (spec Section G): nine collections, default site pages,
 * shipping settings, and clearly-labelled SAMPLE products (3 per
 * collection). Idempotent — safe to re-run (upserts by slug/code/key).
 *
 * Run: bun run appwrite:seed   (requires `bun run appwrite:setup` first)
 */

import { Client, TablesDB, ID, Query } from "node-appwrite";
import type { Models } from "node-appwrite";

import { COLLECTION_SEEDS, DEFAULT_SETTINGS } from "../src/lib/constants";
import { SAMPLE_PRODUCTS } from "../src/lib/sample-data";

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

type Row = Models.Row;

async function findBy(tableId: string, key: string, value: string): Promise<Row | null> {
  const res = await tables.listRows({ databaseId: DATABASE_ID, tableId, queries: [Query.equal(key, value), Query.limit(1)] });
  return res.rows[0] ?? null;
}

const SITE_PAGES: { slug: string; title: string; body: string }[] = [
  {
    slug: "about-us",
    title: "About Us",
    body: `Sutarya Rugs is a small rug house from Bhadohi, Uttar Pradesh — the town India's hand-knotted carpet trade has called home for over a century.\n\nWe work directly with weaver families in and around Bhadohi. There is no middle layer and no factory floor: rugs are knotted and woven in weaver homes, on looms that often belong to the family. When you buy from us, the largest share of what you pay goes to the hands that made the piece.\n\nToday we ship hand-knotted wool rugs, handwoven durries, kilims, jute weaves, rugs for children, and a carefully chosen range of wooden, brass, woven and embroidered handicrafts from the same artisan network. Everything is made in India, priced in rupees, and built to be lived on — not looked at.`,
  },
  {
    slug: "our-story",
    title: "Our Story",
    body: `Every rug town has an origin story. Ours begins with a loom in a courtyard.\n\nOur founder grew up around Bhadohi's weavers — cousins who could read a design sheet like a book, neighbours whose looms filled the afternoon with a soft wooden rhythm. What they made travelled to showrooms in Delhi and Mumbai, then to living rooms in Europe and America. What they earned was a fraction of the price tag.\n\nSutarya Rugs began in 2026 with a simple decision: sell what the weavers make, directly, and say exactly who made it. We started with nine collections and a promise — every product page names the material, the weave and the origin, because that is the information a fair purchase deserves.\n\nWe are still small and we intend to stay that way. Small means we can tell you which family wove your rug, how many weeks it took, and exactly what happens if it doesn't work out in your home.`,
  },
  {
    slug: "craftsmanship",
    title: "Craftsmanship",
    body: `## How a hand-knotted rug is made\n\nA hand-knotted rug begins as a design graph — a map of knots, one cell per knot. A weaver ties each knot by hand around the warp threads, row after row, trimming and shearing as the pile grows. A 6 × 9 ft rug at a standard knot density carries well over half a million knots and takes a family of weavers around four to six weeks.\n\n## The weaves we work with\n\n- **Hand-knotted** — the classic Bhadohi craft. Dense, durable, one-of-a-kind.\n- **Handwoven / flatweave** — no pile; the same yarn, woven flat. Kilims and durries live here.\n- **Hand-tufted** — a tufting gun pushes yarn through a stretched canvas. Crisper patterns, friendlier prices, still finished entirely by hand.\n- **Braided & other techniques** — for jute baskets, macramé and mixed-material pieces.\n\n## What "handmade" means for your rug\n\nSlight irregularity is the signature of a human hand: a knot column that breathes, edges that aren't laser-straight, tone that shifts across the pile. None of these are defects. They are the difference between a floor covering and a craft.`,
  },
  {
    slug: "faq",
    title: "Frequently Asked Questions",
    body: `## Ordering\n\n**Can I order without creating an account?**\nYes — guest checkout is available. You will need an account only to see your order history.\n\n**Can I request a size or colour you don't stock?**\nYes. Use the custom order form and describe what you need; our weavers will quote and confirm before anything is made.\n\n## Payments\n\n**What payment methods do you accept?**\nUPI, cards and netbanking through Razorpay, plus Cash on Delivery on eligible orders.\n\n**Is COD available on every order?**\nCOD is available on orders below a configurable limit and to serviceable pincodes. The limit is shown at checkout.\n\n## Shipping & delivery\n\n**How long does delivery take?**\nRugs dispatch in 3–5 working days and typically arrive within 5–10 working days across India.\n\n**How is shipping calculated?**\nBy weight band; orders above the free-shipping threshold ship free. The threshold is shown in your cart.\n\n## Returns\n\n**Can I return a rug?**\nUndamaged rugs can be returned within 7 days of delivery. See our Refunds & Returns policy for the full terms.`,
  },
  {
    slug: "contact",
    title: "Contact Us",
    body: `We answer every message within one working day.\n\n- **Email:** hello@sutaryarugs.in\n- **WhatsApp:** the floating chat button on any page (fastest)\n- **Workshop:** Bhadohi, Uttar Pradesh, India\n\nFor wholesale and B2B enquiries, please use the [wholesale form](/wholesale) — it reaches our bulk desk directly.\n\nFor custom sizes, colours and designs, use the [custom order form](/custom-order).`,
  },
  {
    slug: "shipping-delivery-policy",
    title: "Shipping & Delivery Policy",
    body: `## Dispatch\n\nIn-stock rugs and handicrafts are dispatched within 3–5 working days of a confirmed order or successful payment. Custom-made rugs are quoted individually; typical lead time is 4–8 weeks.\n\n## Shipping charges\n\nShipping is charged by weight band and shown before you pay. Orders at or above the free-shipping threshold (₹4,999 at launch) ship free anywhere in India.\n\n## Delivery time\n\nMost addresses in India receive deliveries within 5–10 working days of dispatch. Remote pincodes may take longer. Once your order ships, you will receive a courier name and tracking number by email, and you can track your order anytime on the Track Order page.\n\n## Cash on Delivery\n\nCOD is offered on eligible orders below the COD limit and to serviceable pincodes. If COD is unavailable for your pincode, checkout will show online payment options only.\n\n## Damaged or lost shipments\n\nIf a parcel arrives damaged, refuse delivery if possible and contact us immediately. If damage is discovered after opening, send photos within 48 hours of delivery and we will arrange a replacement or refund per the Refunds & Returns policy.`,
  },
  {
    slug: "refund-return-policy",
    title: "Refund & Return Policy",
    body: `## 7-day returns\n\nYou may return an undamaged, unused rug or handicraft within 7 days of delivery for a full refund of the product price. The item must be in its original condition, with packaging where practical. Return shipping for change-of-mind returns is paid by the customer.\n\n## How to start a return\n\nWrite to us from the Contact page or reply to your order confirmation email with your order number. We will confirm eligibility and arrange a reverse pickup where the courier serves your pincode.\n\n## Refund timelines\n\nOnce the return reaches us and passes inspection, refunds are issued within 5–7 working days. Online payments are refunded to the original payment method; COD orders are refunded by UPI or bank transfer to an account you nominate.\n\n## Custom-made and wholesale orders\n\nCustom-size and custom-design rugs are made to order and are not returnable unless they arrive damaged or do not match the agreed specification.\n\n## Damaged or incorrect items\n\nIf your order arrives damaged or is not what you ordered, contact us within 48 hours with photographs. We will arrange a free replacement or a full refund including shipping.`,
  },
  {
    slug: "cancellation-policy",
    title: "Cancellation Policy",
    body: `## Before dispatch\n\nYou can cancel any order before it is dispatched — free of charge. Use the Contact page or reply to your confirmation email with your order number. Prepaid orders are refunded in full within 5–7 working days of cancellation.\n\n## After dispatch\n\nOnce an order is dispatched it cannot be cancelled; please use the 7-day return window instead.\n\n## Custom orders\n\nCustom-made rugs enter production on confirmation. They can be cancelled free of charge within 48 hours of confirming the quote; after production begins, the advance is non-refundable.\n\n## Our side\n\nIf we cannot fulfil an order (stock error, courier serviceability, payment verification failure), we will cancel it promptly and refund any amount taken, in full.`,
  },
  {
    slug: "payment-information",
    title: "Payment Information",
    body: `## Online payments\n\nWe accept UPI, credit and debit cards, and netbanking through Razorpay, India's widely used payment gateway. Your card details never touch our servers — Razorpay handles them under PCI-DSS compliance.\n\nEvery online payment is verified server-side against Razorpay's signature before your order is confirmed.\n\n## Cash on Delivery\n\nCOD is available on eligible orders below the COD limit to serviceable pincodes. Pay the courier in cash (or UPI where offered) when your order arrives. The eligible amount is shown automatically at checkout.\n\n## Invoices\n\nA GST invoice is issued with every order and is also available from your account's order history.\n\n## Currency\n\nAll prices are in Indian Rupees (₹). International shipping and multi-currency pricing may arrive later — write to us if you need a rug shipped outside India.`,
  },
  {
    slug: "privacy-policy",
    title: "Privacy Policy",
    body: `## What we collect\n\nWhen you browse the store we collect what is needed to serve you: pages requested and basic device information. When you create an account or place an order we collect your name, email, phone, and shipping address — used only to fulfil your order and keep you informed about it.\n\n## What we never do\n\nWe do not sell or rent your personal information. We do not store card numbers. We do not send marketing email without your consent.\n\n## Payments\n\nOnline payments are processed by Razorpay. Payment confirmation data (order id, payment id, amount) is stored to reconcile orders; card details stay with Razorpay.\n\n## Third parties\n\nWe use Appwrite (accounts, database, image storage), Razorpay (payments), email delivery for order notifications, and a courier partner for delivery. Each receives only the data required for its job.\n\n## Your rights\n\nWrite to hello@sutaryarugs.in to access, correct or delete your data, or to close your account. Order records are retained as required by tax law.\n\n## Contact\n\nQuestions about this policy: hello@sutaryarugs.in`,
  },
  {
    slug: "terms-of-service",
    title: "Terms of Service",
    body: `## The agreement\n\nBy using sutaryarugs.in you agree to these terms. If you disagree with any part, please do not use the store.\n\n## Products\n\nOur products are handmade: dimensions may vary by up to 5%, and colours may vary slightly between screens and between dye lots. These variations are inherent to handcraft, not defects. Sample and placeholder products shown before launch are clearly marked and are not for sale.\n\n## Orders and pricing\n\nAll prices are in Indian Rupees and include applicable taxes unless stated otherwise. An order is a request to buy; the contract forms when we confirm the order or payment is verified. If an order cannot be fulfilled, it is cancelled and fully refunded.\n\n## Accounts\n\nYou are responsible for keeping your account credentials safe. We may suspend accounts used for fraud or abuse.\n\n## Liability\n\nOur liability for any claim relating to an order is limited to the amount paid for that order. Nothing in these terms limits rights you have under Indian consumer law.\n\n## Governing law\n\nThese terms are governed by the laws of India; disputes are subject to the courts of Uttar Pradesh.`,
  },
  {
    slug: "site-map",
    title: "Site Map",
    body: `## Collections\n\n- [All collections](/collections)\n- Handwoven Rugs · Handwoven Wool Rugs · Jute Rugs · Kilim Rugs · Playful Wool Rugs\n- Wooden Crafts · Brass Handicrafts · Wall Hanging · Kitchen & Dining\n\n## Shopping\n\n- [Search](/search) · [Your bag](/cart) · [Track an order](/track-order) · [Wishlist](/wishlist)\n- [Custom orders](/custom-order) · [Wholesale](/wholesale)\n\n## Account\n\n- [Sign in](/login) · [Create account](/signup) · [Order history](/account/orders)\n\n## Learn\n\n- [Journal](/blog) · [Craftsmanship](/pages/craftsmanship) · [Our story](/pages/our-story) · [FAQ](/pages/faq)\n\n## Policies\n\n- [Shipping & Delivery](/pages/shipping-delivery-policy) · [Refunds & Returns](/pages/refund-return-policy) · [Cancellation](/pages/cancellation-policy) · [Payment](/pages/payment-information) · [Privacy](/pages/privacy-policy) · [Terms](/pages/terms-of-service) · [Contact](/pages/contact)`,
  },
];

const SAMPLE_BLOG_POST = {
  title: "Sample post: how to read a rug's knot count",
  slug: "sample-how-to-read-knot-count",
  excerpt:
    "A short sample journal post explaining knot density — delete me from Admin → Blog and write your own. (Sample content, clearly marked.)",
  body: `*This is SAMPLE content for the blog preview. Replace it from Admin → Blog.*\n\nKnot count is the number of knots tied per square inch of a hand-knotted rug. More knots means a finer, more detailed surface — and many more weeks of work.\n\n## How to check\n\nTurn a corner of the rug and look at the back. The clearer the pattern on the back, the finer the knotting. Count the knots along one inch of warp and one inch of weft and multiply.\n\n## What matters more\n\nKnot count is one measure of fineness, not of quality on its own. Wool, dye and washing matter just as much. A well-washed 100-knot rug will outlive a poorly finished 200-knot one.`,
};

async function seedCollections() {
  for (const c of COLLECTION_SEEDS) {
    const existing = await findBy("collections", "slug", c.slug);
    const data = {
      name: c.name,
      slug: c.slug,
      group: c.group,
      description: c.description,
      imageUrl: `/samples/collection-${c.slug}.png`,
      sortOrder: c.sortOrder,
      isActive: true,
    };
    if (existing) {
      await tables.updateRow({ databaseId: DATABASE_ID, tableId: "collections", rowId: existing.$id, data });
    } else {
      await tables.createRow({ databaseId: DATABASE_ID, tableId: "collections", rowId: ID.unique(), data });
    }
  }
  console.log(`Seeded ${COLLECTION_SEEDS.length} collections`);
}

async function seedProducts() {
  const collectionRows = (await tables.listRows({ databaseId: DATABASE_ID, tableId: "collections", queries: [Query.limit(1000)] })).rows;
  const bySlug = new Map(collectionRows.map((c) => [c.slug as string, c.$id]));

  for (const p of SAMPLE_PRODUCTS) {
    const collectionId = bySlug.get(p.collectionSlug);
    if (!collectionId) throw new Error(`Seed: collection not found for product ${p.slug}`);

    const existing = await findBy("products", "slug", p.slug);
    if (existing) {
      // Update basics; keep stock/prices editable by admin after first seed.
      await tables.updateRow({
        databaseId: DATABASE_ID,
        tableId: "products",
        rowId: existing.$id,
        data: {
          name: p.name,
          collectionId,
          shortDescription: p.shortDescription,
          description: p.description,
          material: p.material,
          weaveType: p.weaveType,
          origin: p.origin,
          colors: p.colors,
          tags: p.tags,
          careInstructions: p.careInstructions,
          weightGrams: p.weightGrams,
          isFeatured: p.isFeatured,
          isNew: p.isNew,
          seoTitle: `${p.name} — Sutarya Rugs`,
          seoDescription: p.shortDescription,
        },
      });
      continue;
    }

    const productId = ID.unique();
    await tables.createRow({
      databaseId: DATABASE_ID,
      tableId: "products",
      rowId: productId,
      data: {
        name: p.name,
        slug: p.slug,
        collectionId,
        shortDescription: p.shortDescription,
        description: p.description,
        material: p.material,
        weaveType: p.weaveType,
        origin: p.origin,
        colors: p.colors,
        tags: p.tags,
        careInstructions: p.careInstructions,
        weightGrams: p.weightGrams,
        isFeatured: p.isFeatured,
        isNew: p.isNew,
        seoTitle: `${p.name} — Sutarya Rugs`,
        seoDescription: p.shortDescription,
        archivedAt: null,
        isActive: true,
      },
    });
    await tables.createRows({
      databaseId: DATABASE_ID,
      tableId: "product_variants",
      rows: p.variants.map((v) => ({
        productId,
        sku: v.sku,
        label: v.label,
        widthCm: v.widthCm,
        lengthCm: v.lengthCm,
        pricePaise: v.pricePaise,
        compareAtPaise: v.compareAtPaise,
        stock: v.stock,
        isActive: true,
      })),
    });
    if (p.images.length > 0) {
      await tables.createRows({
        databaseId: DATABASE_ID,
        tableId: "product_images",
        rows: p.images.map((img, i) => ({
          productId,
          url: img.file,
          alt: img.alt,
          sortOrder: i,
          isPrimary: i === 0,
        })),
      });
    }
  }
  console.log(`Seeded ${SAMPLE_PRODUCTS.length} SAMPLE products (3 per collection)`);
}

async function seedPages() {
  for (const page of SITE_PAGES) {
    const existing = await findBy("site_pages", "slug", page.slug);
    const data = {
      title: page.title,
      slug: page.slug,
      body: page.body,
      seoTitle: `${page.title} — Sutarya Rugs`,
      seoDescription: `${page.title} — Sutarya Rugs, handwoven in Bhadohi.`,
      published: true,
    };
    if (existing) {
      await tables.updateRow({ databaseId: DATABASE_ID, tableId: "site_pages", rowId: existing.$id, data });
    } else {
      await tables.createRow({ databaseId: DATABASE_ID, tableId: "site_pages", rowId: ID.unique(), data });
    }
  }
  console.log(`Seeded ${SITE_PAGES.length} site pages`);
}

async function seedBlog() {
  const existing = await findBy("blog_posts", "slug", SAMPLE_BLOG_POST.slug);
  if (!existing) {
    await tables.createRow({
      databaseId: DATABASE_ID,
      tableId: "blog_posts",
      rowId: ID.unique(),
      data: {
        title: SAMPLE_BLOG_POST.title,
        slug: SAMPLE_BLOG_POST.slug,
        excerpt: SAMPLE_BLOG_POST.excerpt,
        body: SAMPLE_BLOG_POST.body,
        coverImage: "/samples/collection-kilim-rugs.png",
        published: true,
        publishedAt: new Date().toISOString(),
        seoTitle: "How to read a rug's knot count — Sutarya Rugs Journal",
        seoDescription: SAMPLE_BLOG_POST.excerpt,
      },
    });
  }
  console.log("Seeded 1 SAMPLE blog post (delete from admin and add your own)");
}

async function seedSettings() {
  const settings: Record<string, unknown> = {
    store: {
      name: "Sutarya Rugs",
      tagline: "Handwoven in Bhadohi",
      email: DEFAULT_SETTINGS.supportEmail,
      phone: DEFAULT_SETTINGS.supportPhone,
      whatsappNumber: null, // null => WhatsApp buttons hidden until set
      address: "Bhadohi, Uttar Pradesh, India",
    },
    announcement: {
      text: DEFAULT_SETTINGS.announcementText,
      enabled: true,
    },
    shipping: {
      freeThresholdPaise: DEFAULT_SETTINGS.freeShippingThresholdPaise,
      bands: [
        { maxKg: 2, feePaise: 9900, label: "Up to 2 kg" },
        { maxKg: 5, feePaise: 14900, label: "2 – 5 kg" },
        { maxKg: 20, feePaise: 24900, label: "5 – 20 kg" },
        { maxKg: null, feePaise: 39900, label: "Above 20 kg" },
      ],
    },
    cod: {
      enabled: DEFAULT_SETTINGS.codEnabled,
      maxOrderPaise: DEFAULT_SETTINGS.codMaxOrderPaise,
    },
    lowStockThreshold: DEFAULT_SETTINGS.lowStockThreshold,
  };

  for (const [key, value] of Object.entries(settings)) {
    await tables.upsertRow({
      databaseId: DATABASE_ID,
      tableId: "site_settings",
      rowId: key,
      data: { value: JSON.stringify(value) },
    });
  }
  console.log(`Seeded ${Object.keys(settings).length} setting groups`);
}

async function main() {
  console.log("Seeding Sutarya Rugs (Appwrite)…\n");
  await seedCollections();
  await seedProducts();
  await seedPages();
  await seedBlog();
  await seedSettings();
  console.log("\nSeed complete. Reminder: all products are SAMPLE data — replace from admin.");
  console.log("Next: create your account at /signup, then run `bun run create-admin` to promote it.");
}

main().catch((e) => {
  console.error("Seed failed:", e);
  process.exit(1);
});
