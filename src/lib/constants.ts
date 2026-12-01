/**
 * Store-wide constants.
 * The nine collections are fixed by spec Section F (seeded in Phase 2,
 * editable from admin afterwards). These defaults are also the seed source.
 */

export const SITE_NAME = "Sutarya Rugs";
export const SITE_TAGLINE = "Handwoven in Bhadohi";
export const DEFAULT_SITE_URL = "https://sutaryarugs.in";

export type CollectionGroup = "RUGS" | "HANDICRAFTS";

export type CollectionSeed = {
  name: string;
  slug: string;
  group: CollectionGroup;
  description: string;
  sortOrder: number;
};

/** The nine collections, exactly as specified (slug-for-slug). */
export const COLLECTION_SEEDS: CollectionSeed[] = [
  {
    name: "Handwoven Rugs",
    slug: "handwoven-rugs",
    group: "RUGS",
    description: "Rugs woven by hand on traditional looms by weaver families of Bhadohi.",
    sortOrder: 1,
  },
  {
    name: "Handwoven Wool Rugs",
    slug: "handwoven-wool-rugs",
    group: "RUGS",
    description: "Pure and blended wool rugs, handwoven for warmth and quiet durability.",
    sortOrder: 2,
  },
  {
    name: "Jute Rugs",
    slug: "jute-rugs",
    group: "RUGS",
    description: "Breathable natural jute rugs — earthy texture, easy care, honest material.",
    sortOrder: 3,
  },
  {
    name: "Kilim Rugs",
    slug: "kilim-rugs",
    group: "RUGS",
    description: "Flatweave kilims with geometric motifs, reversible and lightweight.",
    sortOrder: 4,
  },
  {
    name: "Playful Wool Rugs",
    slug: "playful-wool-rugs",
    group: "RUGS",
    description: "Kids' rugs in animal and character shapes — soft wool, playful colour.",
    sortOrder: 5,
  },
  {
    name: "Wooden Crafts",
    slug: "wooden-crafts",
    group: "HANDICRAFTS",
    description: "Carved and turned wooden pieces from artisan workshops.",
    sortOrder: 6,
  },
  {
    name: "Brass Handicrafts",
    slug: "brass-handicrafts",
    group: "HANDICRAFTS",
    description: "Cast and engraved brass — idols, decor and utility ware.",
    sortOrder: 7,
  },
  {
    name: "Wall Hanging",
    slug: "wall-hanging",
    group: "HANDICRAFTS",
    description: "Woven and embroidered wall pieces to warm a bare wall.",
    sortOrder: 8,
  },
  {
    name: "Kitchen & Dining",
    slug: "kitchen-dining",
    group: "HANDICRAFTS",
    description: "Handmade table linen and kitchen accents for slow meals.",
    sortOrder: 9,
  },
];

/** Weave types (spec Section G — Product.weaveType enum). */
export const WEAVE_TYPES = [
  "HAND_KNOTTED",
  "HANDWOVEN",
  "HAND_TUFTED",
  "FLATWEAVE",
  "OTHER",
] as const;
export type WeaveType = (typeof WEAVE_TYPES)[number];

export const WEAVE_TYPE_LABELS: Record<WeaveType, string> = {
  HAND_KNOTTED: "Hand-knotted",
  HANDWOVEN: "Handwoven",
  HAND_TUFTED: "Hand-tufted",
  FLATWEAVE: "Flatweave",
  OTHER: "Other",
};

/** Sort options on collection pages (spec Section I). */
export const SORT_OPTIONS = [
  { value: "featured", label: "Featured" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "newest", label: "Newest" },
] as const;
export type SortValue = (typeof SORT_OPTIONS)[number]["value"];

/** Default store settings used by the seed (editable later in admin). */
export const DEFAULT_SETTINGS = {
  announcementText: "Handwoven in Bhadohi — free shipping on orders above ₹4,999",
  freeShippingThresholdPaise: 499900,
  codEnabled: true,
  codMaxOrderPaise: 5000000,
  /** COD advance collected online at checkout (percent of total, Fix request 2 §3). */
  codAdvancePercent: 40,
  /** Default COD advance refund policy (admin-configurable). */
  codRefundPolicyText:
    "Cancel before dispatch and 100% of your advance is refunded to the original UPI account within 7 working days. After dispatch, the balance amount is refunded per our return policy.",
  /** Empty list = every valid Indian pincode is COD-serviceable. */
  codServiceablePincodes: [] as string[],
  lowStockThreshold: 3,
  supportEmail: "step.tech.h@gmail.com",
  supportPhone: "+91 90000 00000",
};

/** Enquiry / support inbox shown across the storefront. */
export const SUPPORT_EMAIL = "step.tech.h@gmail.com";

/** Founder of Sutarya Rugs (about page, invoices, story). */
export const FOUNDER_NAME = "Utkarsh Maurya";
