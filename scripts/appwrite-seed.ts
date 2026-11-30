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
    body: `Sutarya Rugs is a small rug house from Bhadohi, Uttar Pradesh — the town India's hand-knotted carpet trade has called home for over a century.

We work directly with weaver families in and around Bhadohi. There is no middle layer and no factory floor: rugs are knotted and woven in weaver homes, on looms that often belong to the family. When you buy from us, the largest share of what you pay goes to the hands that made the piece.

## Our founder

**Utkarsh Maurya** grew up in the carpet belt of Bhadohi, among weavers whose craft fills showrooms across the world while their own names stay unknown. Sutarya Rugs is his answer to that imbalance — a store that sells what the weavers make, directly, and says exactly who made it. Utkarsh leads sourcing, checks every rug before dispatch, and answers customer mail personally.

## What we make

Today we ship hand-knotted wool rugs, handwoven durries, kilims, jute weaves, rugs for children, and a carefully chosen range of wooden, brass, woven and embroidered handicrafts from the same artisan network. Everything is made in India, priced in rupees, and built to be lived on — not looked at.

## Why buy direct

- **Fair share for makers** — no export houses, no commission agents between you and the loom.
- **Honest product pages** — every listing names the material, the weave and the origin.
- **One owner, one inbox** — write to step.tech.h@gmail.com and the founder replies.`,
  },
  {
    slug: "our-story",
    title: "Our Story",
    body: `Every rug town has an origin story. Ours begins with a loom in a courtyard.

**Utkarsh Maurya**, our founder, grew up around Bhadohi's weavers — cousins who could read a design sheet like a book, neighbours whose looms filled the afternoon with a soft wooden rhythm. What they made travelled to showrooms in Delhi and Mumbai, then to living rooms in Europe and America. What they earned was a fraction of the price tag.

Sutarya Rugs began in 2026 with a simple decision made by Utkarsh: sell what the weavers make, directly, and say exactly who made it. We started with nine collections and a promise — every product page names the material, the weave and the origin, because that is the information a fair purchase deserves.

We are still small and we intend to stay that way. Small means Utkarsh can tell you which family wove your rug, how many weeks it took, and exactly what happens if it doesn't work out in your home.`,
  },
  {
    slug: "craftsmanship",
    title: "Craftsmanship",
    body: `## How a hand-knotted rug is made

A hand-knotted rug begins as a design graph — a map of knots, one cell per knot. A weaver ties each knot by hand around the warp threads, row after row, trimming and shearing as the pile grows. A 6 × 9 ft rug at a standard knot density carries well over half a million knots and takes a family of weavers around four to six weeks.

## The weaves we work with

- **Hand-knotted** — the classic Bhadohi craft. Dense, durable, one-of-a-kind.
- **Handwoven / flatweave** — no pile; the same yarn, woven flat. Kilims and durries live here.
- **Hand-tufted** — a tufting gun pushes yarn through a stretched canvas. Crisper patterns, friendlier prices, still finished entirely by hand.
- **Braided & other techniques** — for jute baskets, macramé and mixed-material pieces.

## Quality before dispatch

Every piece is inspected by hand before it leaves Bhadohi — pile direction, edge binding, colour matching against the approved sample, and a final vacuum and roll. If a piece fails, it stays with us.

## What "handmade" means for your rug

Slight irregularity is the signature of a human hand: a knot column that breathes, edges that aren't laser-straight, tone that shifts across the pile. None of these are defects. They are the difference between a floor covering and a craft.`,
  },
  {
    slug: "faq",
    title: "Frequently Asked Questions",
    body: `## Ordering

**Can I order without creating an account?**
Yes — guest checkout is available. You will need an account only to see your order history.

**Can I request a size or colour you don't stock?**
Yes. Use the [custom order form](/custom-order) and describe what you need; our weavers will quote and confirm before anything is made.

## Payments

**What payment methods do you accept?**
Online payments by **UPI** (scan a QR or use PhonePe, Google Pay, Paytm, or any UPI app) and **Cash on Delivery** on eligible orders.

**Is my UPI payment confirmed instantly?**
Yes — the payment page watches for the bank confirmation and your order is confirmed automatically, usually within seconds. Every payment is matched to its bank reference number (UTR) before the order moves to confirmed.

**Is COD available on every order?**
COD is available on orders below a configurable limit and to serviceable pincodes. The limit is shown at checkout.

**Do you accept cards or netbanking?**
Not yet — UPI and COD only for now.

## Shipping & delivery

**How long does delivery take?**
Rugs dispatch in 3–5 working days and typically arrive within 5–10 working days across India.

**How is shipping calculated?**
By weight band; orders above the free-shipping threshold (₹4,999) ship free. The threshold is shown in your cart.

## Returns

**Can I return a rug?**
Undamaged rugs can be returned within 7 days of delivery. See our [Refunds & Returns policy](/pages/refund-return-policy) for the full terms.

**Still unsure about something?**
Write to step.tech.h@gmail.com — we reply within one working day.`,
  },
  {
    slug: "contact",
    title: "Contact Us",
    body: `We answer every message within one working day — usually much faster.

- **Email:** [step.tech.h@gmail.com](mailto:step.tech.h@gmail.com)
- **WhatsApp:** the floating chat button on any page (fastest)
- **Workshop:** Bhadohi, Uttar Pradesh, India

For wholesale and B2B enquiries, please use the [wholesale form](/wholesale) — it reaches our bulk desk directly.

For custom sizes, colours and designs, use the [custom order form](/custom-order).

For order status, the [Track Order page](/track-order) shows live status with just your order number and the email or phone used at checkout.`,
  },
  {
    slug: "shipping-delivery-policy",
    title: "Shipping & Delivery Policy",
    body: `## Dispatch

In-stock rugs and handicrafts are dispatched within **3–5 working days** of a confirmed order or verified payment. Custom-made rugs are quoted individually; typical lead time is 4–8 weeks, and we update you at every milestone (loom started, weaving, washing, final QC).

## Shipping charges

Shipping is charged by weight band and shown before you pay:

- Up to 2 kg — ₹99
- 2 – 5 kg — ₹149
- 5 – 20 kg — ₹249
- Above 20 kg — ₹399

Orders at or above the free-shipping threshold (**₹4,999**) ship free anywhere in India.

## Delivery time

Most addresses in India receive deliveries within **5–10 working days of dispatch**. Remote and North-East pincodes may take longer. Once your order ships, you receive the courier name and tracking number by email, and you can track your order anytime on the [Track Order page](/track-order).

## Cash on Delivery

COD is offered on eligible orders below the COD limit to serviceable pincodes. If COD is unavailable for your pincode, checkout shows online payment only.

## Order confirmation calls

For high-value and COD orders our team may call or WhatsApp you to confirm the delivery address before dispatch. This is a fraud-prevention step; we never ask for card numbers, OTPs or UPI PINs on a call.

## Damaged or lost shipments

If a parcel arrives damaged, refuse delivery if possible and contact us immediately. If damage is discovered after opening, send photos within **48 hours of delivery** and we will arrange a replacement or refund per the [Refunds & Returns policy](/pages/refund-return-policy). Lost shipments are re-shipped or refunded in full once the courier confirms the loss — usually within 7 working days.

## International shipping

We currently ship within India only. Write to step.tech.h@gmail.com if you need a rug shipped abroad and we will quote case by case.

Questions? Write to [step.tech.h@gmail.com](mailto:step.tech.h@gmail.com).`,
  },
  {
    slug: "refund-return-policy",
    title: "Refund & Return Policy",
    body: `## 7-day returns

You may return an undamaged, unused rug or handicraft within **7 days of delivery** for a full refund of the product price. The item must be in its original condition, with packaging where practical. Return shipping for change-of-mind returns is paid by the customer.

## What cannot be returned

- Custom-size and custom-design rugs (made to order), unless damaged or not matching the agreed specification.
- Items damaged after delivery through use, washing or misuse.
- Handicrafts marked final-sale at the time of purchase (clearly labelled before you pay).

## How to start a return

Write to [step.tech.h@gmail.com](mailto:step.tech.h@gmail.com) or reply to your order confirmation email with your order number (format SR-YYYY-NNNNNN) and a photo of the item. We confirm eligibility within one working day and arrange a reverse pickup where the courier serves your pincode.

## Refund timelines and method

Once the return reaches us and passes inspection, refunds are issued within **5–7 working days**:

- **UPI orders** — refunded to the same UPI / bank account the payment came from.
- **COD orders** — refunded by UPI or bank transfer to an account you nominate.

Because our payment gateway settles directly to the store's UPI account, refunds are issued manually after inspection — you receive a confirmation email with the reference number the moment it is sent.

## Damaged or incorrect items

If your order arrives damaged or is not what you ordered, contact us within **48 hours** with photographs. We arrange a **free replacement or a full refund including shipping** — the return pickup is on us.

## Cancellations before dispatch

See the [Cancellation Policy](/pages/cancellation-policy) — prepaid orders cancelled before dispatch are refunded in full within 5–7 working days.

Questions? Write to [step.tech.h@gmail.com](mailto:step.tech.h@gmail.com).`,
  },
  {
    slug: "cancellation-policy",
    title: "Cancellation Policy",
    body: `## By you, before dispatch

You can cancel any order **before it is dispatched** — free of charge. Use the [Contact page](/pages/contact) or reply to your confirmation email with your order number. Prepaid orders are refunded in full within 5–7 working days of cancellation.

## By you, after dispatch

Once an order is dispatched it cannot be cancelled; please use the 7-day return window instead (see the [Refunds & Returns policy](/pages/refund-return-policy)). Refusing a COD delivery counts as a return, and repeated refusals may restrict COD for the address.

## Custom orders

Custom-made rugs enter production on confirmation. They can be cancelled **free of charge within 48 hours** of confirming the quote; after production begins, the advance is non-refundable because yarn is dyed and loom time is blocked for your piece.

## By us

If we cannot fulfil an order — stock error, courier serviceability, payment verification failure — we cancel it promptly and refund any amount taken, in full. You are notified by email with the reason.

## Payment-session expiry

Unpaid UPI orders do not need cancellation: the payment link simply expires and no money leaves your account. If you were charged but the order still shows "payment pending", contact us with the UPI reference — we reconcile and confirm the same day.

Questions? Write to [step.tech.h@gmail.com](mailto:step.tech.h@gmail.com).`,
  },
  {
    slug: "payment-information",
    title: "Payment Information",
    body: `## Online payment — UPI

We accept online payments by **UPI** through FamGateway, a zero-fee UPI automation platform. At checkout you are taken to a secure payment page where you can:

- **Scan the QR code** with any UPI app (PhonePe, Google Pay, Paytm, BHIM, or your bank's app), or
- **Tap the pay button on mobile** to open your UPI app directly.

The payment lands directly in the store's registered UPI account — there is no intermediary wallet holding your money.

## How your payment is verified

Every payment is matched to its unique **bank reference number (UTR)** before your order is confirmed. The amount you pay is fixed by the payment session and always equals the order total computed by our server — you can never be overcharged or asked for a different amount. Verification is automatic and usually completes within seconds; your order page updates on its own.

## Payment session validity

A UPI payment link stays valid for a short window (the exact time is shown on the payment page). If it expires before you pay, no money has left your account — open your order page and tap **"Try paying again"** for a fresh link, any time.

## Cash on Delivery

COD is available on eligible orders below the COD limit to serviceable pincodes. Pay the courier in cash (or UPI where offered) when your order arrives. The eligible amount is shown automatically at checkout.

## Security

- We never ask for your card number, CVV, OTP or UPI PIN — on the website, on a call, or on WhatsApp.
- Payments move bank-to-bank over UPI; no card data is ever stored by us.
- The payment page is served by the gateway over HTTPS.

## Invoices

A GST invoice is issued with every order and is also available from your account's order history.

## Currency

All prices are in Indian Rupees (₹) and include applicable taxes unless stated otherwise.

Questions about a payment? Write to [step.tech.h@gmail.com](mailto:step.tech.h@gmail.com) with your order number and UPI reference.`,
  },
  {
    slug: "privacy-policy",
    title: "Privacy Policy",
    body: `## What we collect

When you browse the store we collect what is needed to serve you: pages requested and basic device information. When you create an account or place an order we collect your name, email, phone, and shipping address — used only to fulfil your order and keep you informed about it.

## What we never do

We do not sell or rent your personal information. We do not store card numbers. We do not send marketing email without your consent.

## Payments

Online payments are processed by **FamGateway** over UPI. Payment confirmation data (session id, bank UTR reference, amount) is stored to reconcile and support orders; the money moves directly between your bank and the store's UPI account. No card or UPI credentials ever reach our servers.

## Third parties we rely on

- **Appwrite** (accounts, database, image storage)
- **FamGateway** (UPI payment sessions and verification)
- **Email delivery** for order notifications
- **Courier partners** for delivery

Each receives only the data required for its job.

## Cookies

We use a small number of essential cookies: your session (sign-in), your bag and wishlist (local storage), and a short-lived order-reference cookie after checkout so your browser can open its own confirmation page. No advertising or cross-site tracking cookies are used.

## Your rights

Write to [step.tech.h@gmail.com](mailto:step.tech.h@gmail.com) to access, correct or delete your data, or to close your account. Order records are retained as required by Indian tax law.

## Grievance officer

Utkarsh Maurya, Bhadohi, Uttar Pradesh — step.tech.h@gmail.com. Complaints are acknowledged within 48 hours and resolved within 15 days.

## Contact

Questions about this policy: [step.tech.h@gmail.com](mailto:step.tech.h@gmail.com).`,
  },
  {
    slug: "terms-of-service",
    title: "Terms & Conditions",
    body: `## The agreement

By using this store you agree to these terms. If you disagree with any part, please do not use it.

## Products

Our products are handmade: dimensions may vary by up to **5%**, and colours may vary slightly between screens and between dye lots. These variations are inherent to handcraft, not defects. Sample and placeholder products shown before launch are clearly marked and are not for sale.

## Orders and pricing

All prices are in Indian Rupees (₹) and include applicable taxes unless stated otherwise. An order is a request to buy; the contract forms when we confirm the order or your payment is verified. If an order cannot be fulfilled, it is cancelled and fully refunded. We may refuse or cancel orders that appear fraudulent, and prices listed in error may be corrected before dispatch.

## Payments

Online payments are collected by UPI through FamGateway and verified against the bank reference (UTR). Cash on Delivery is available on eligible orders. Refunds follow the [Refunds & Returns policy](/pages/refund-return-policy).

## Delivery

Delivery timelines follow the [Shipping & Delivery policy](/pages/shipping-delivery-policy). Risk in the goods passes to you on delivery; please inspect the parcel on arrival and report damage within 48 hours.

## Accounts

You are responsible for keeping your account credentials safe. We may suspend accounts used for fraud or abuse.

## Acceptable use

Do not attempt to disrupt the store, probe its security, scrape at scale, or place automated orders. Payment links are for your own order only.

## Intellectual property

All product photography, design and text on this site belong to Sutarya Rugs and may not be reproduced commercially without permission.

## Liability

Our liability for any claim relating to an order is limited to the amount paid for that order. Nothing in these terms limits rights you have under Indian consumer law.

## Governing law

These terms are governed by the laws of India; disputes are subject to the courts of Uttar Pradesh.

## Contact

[step.tech.h@gmail.com](mailto:step.tech.h@gmail.com) · Bhadohi, Uttar Pradesh, India`,
  },
  {
    slug: "site-map",
    title: "Site Map",
    body: `## Collections

- [All collections](/collections)
- Handwoven Rugs · Handwoven Wool Rugs · Jute Rugs · Kilim Rugs · Playful Wool Rugs
- Wooden Crafts · Brass Handicrafts · Wall Hanging · Kitchen & Dining

## Shopping

- [Search](/search) · [Your bag](/cart) · [Track an order](/track-order) · [Wishlist](/wishlist)
- [Custom orders](/custom-order) · [Wholesale](/wholesale)

## Account

- [Sign in](/login) · [Create account](/signup) · [Order history](/account/orders)

## Learn

- [Journal](/blog) · [About us](/pages/about-us) · [Our story](/pages/our-story) · [Craftsmanship](/pages/craftsmanship) · [FAQ](/pages/faq)

## Policies

- [Shipping & Delivery](/pages/shipping-delivery-policy) · [Refunds & Returns](/pages/refund-return-policy) · [Cancellation](/pages/cancellation-policy) · [Payment Information](/pages/payment-information) · [Privacy](/pages/privacy-policy) · [Terms & Conditions](/pages/terms-of-service) · [Contact](/pages/contact)`,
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
