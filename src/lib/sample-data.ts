/**
 * SAMPLE CATALOGUE — Phase 1 static preview AND Phase 2 seed source.
 *
 * IMPORTANT: every product here is SAMPLE DATA, created only to demonstrate
 * the layout and to seed the database. None of these are real stock. Product
 * names, descriptions and prices are original placeholders written for this
 * build — nothing is copied from any reference website. The owner replaces
 * them from the admin panel after launch.
 *
 * All prices are integer paise (spec Section G).
 */

import type { CollectionSeed } from "@/lib/constants";
import { COLLECTION_SEEDS, type WeaveType } from "@/lib/constants";

export type SampleVariant = {
  label: string;
  sku: string;
  widthCm: number;
  lengthCm: number;
  pricePaise: number;
  compareAtPaise: number | null;
  stock: number;
};

export type SampleProduct = {
  name: string;
  slug: string;
  collectionSlug: string;
  shortDescription: string;
  description: string;
  material: string;
  weaveType: WeaveType;
  origin: string;
  colors: string[];
  tags: string[];
  careInstructions: string;
  weightGrams: number;
  isFeatured: boolean;
  isNew: boolean;
  images: { file: string; alt: string }[];
  variants: SampleVariant[];
};

const rugSizes = [
  { label: "3 x 5 ft", widthCm: 91, lengthCm: 152 },
  { label: "5 x 8 ft", widthCm: 152, lengthCm: 244 },
  { label: "8 x 10 ft", widthCm: 244, lengthCm: 305 },
];

function rugVariants(
  slug: string,
  prices: [number, number, number],
  compareAt: [number | null, number | null, number | null],
  stocks: [number, number, number],
): SampleVariant[] {
  return rugSizes.map((size, i) => ({
    label: size.label,
    sku: `SR-${slug.toUpperCase().replace(/-/g, "").slice(0, 10)}-${i + 1}`,
    widthCm: size.widthCm,
    lengthCm: size.lengthCm,
    pricePaise: prices[i],
    compareAtPaise: compareAt[i],
    stock: stocks[i],
  }));
}

function singleVariant(
  slug: string,
  label: string,
  pricePaise: number,
  compareAtPaise: number | null,
  stock: number,
  weightGrams = 0,
): SampleVariant[] {
  return [
    {
      label,
      sku: `SR-${slug.toUpperCase().replace(/-/g, "").slice(0, 10)}-1`,
      widthCm: 0,
      lengthCm: 0,
      pricePaise,
      compareAtPaise,
      stock,
    },
  ];
  void weightGrams;
}

function productImages(slug: string, name: string) {
  return [1, 2, 3].map((n) => ({
    file: `/samples/${slug}-${n}.png`,
    alt: `Sample image ${n} of ${name} (sample data)`,
  }));
}

export const SAMPLE_PRODUCTS: SampleProduct[] = [
  // ---------- Handwoven Rugs ----------
  {
    name: "Aarambh Handwoven Cotton Rug",
    slug: "aarambh-handwoven-cotton-rug",
    collectionSlug: "handwoven-rugs",
    shortDescription: "Crisp handwoven cotton with quiet contrast stripes.",
    description:
      "A plain-weave cotton rug made on a pit loom in Bhadohi. Dense warp, firm hand, and a low profile that suits doorways and narrow halls. The contrast border is woven in, not printed. Sample product — replace from admin.",
    material: "Cotton",
    weaveType: "HANDWOVEN",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Ivory", "Charcoal"],
    tags: ["cotton", "stripes", "hallway"],
    careInstructions: "Shake out weekly; spot clean with damp cloth; dry flat in shade.",
    weightGrams: 3200,
    isFeatured: true,
    isNew: false,
    images: productImages("aarambh-handwoven-cotton-rug", "Aarambh Handwoven Cotton Rug"),
    variants: rugVariants("aarambh-handwoven-cotton-rug", [249900, 449900, 799900], [299900, null, null], [8, 6, 4]),
  },
  {
    name: "Dhaara Handwoven Durrie",
    slug: "dhaara-handwoven-durrie",
    collectionSlug: "handwoven-rugs",
    shortDescription: "Reversible durrie in undyed cotton warp.",
    description:
      "A flat, reversible durrie woven from undyed cotton with a fine ribbed surface. Light enough to lift and shake, sturdy enough for everyday rooms. Sample product — replace from admin.",
    material: "Cotton",
    weaveType: "HANDWOVEN",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Natural"],
    tags: ["durrie", "reversible", "undyed"],
    careInstructions: "Hand wash cold or professional clean; do not machine wash.",
    weightGrams: 2800,
    isFeatured: false,
    isNew: true,
    images: productImages("dhaara-handwoven-durrie", "Dhaara Handwoven Durrie"),
    variants: rugVariants("dhaara-handwoven-durrie", [199900, 349900, 649900], [null, null, null], [10, 5, 0]),
  },
  {
    name: "Lehriya Handwoven Accent Rug",
    slug: "lehriya-handwoven-accent-rug",
    collectionSlug: "handwoven-rugs",
    shortDescription: "Small-space accent rug with woven wave motif.",
    description:
      "An accent-size handwoven rug with a gentle wave motif picked out in two close tones. Made for bedside corners and reading nooks. Sample product — replace from admin.",
    material: "Cotton & Wool Blend",
    weaveType: "HANDWOVEN",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Sand", "Rust"],
    tags: ["accent", "wave", "bedside"],
    careInstructions: "Vacuum without beater bar; rotate every few months.",
    weightGrams: 1900,
    isFeatured: false,
    isNew: false,
    images: productImages("lehriya-handwoven-accent-rug", "Lehriya Handwoven Accent Rug"),
    variants: rugVariants("lehriya-handwoven-accent-rug", [159900, 269900, 489900], [199900, 329900, null], [7, 7, 5]),
  },

  // ---------- Handwoven Wool Rugs ----------
  {
    name: "Himalaya Hand-Knotted Wool Rug",
    slug: "himalaya-hand-knotted-wool-rug",
    collectionSlug: "handwoven-wool-rugs",
    shortDescription: "Hand-knotted wool, dense pile, quiet geometry.",
    description:
      "Knotted by hand over several weeks on a vertical loom. New Zealand-blend wool with a deep, even pile that holds its shape under furniture. The border geometry is traditional to the weavers of the Bhadohi belt. Sample product — replace from admin.",
    material: "Wool",
    weaveType: "HAND_KNOTTED",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Fawn", "Ink Blue"],
    tags: ["wool", "hand-knotted", "living room"],
    careInstructions: "Vacuum weekly without beater bar; professional clean every 2–3 years.",
    weightGrams: 12500,
    isFeatured: true,
    isNew: false,
    images: productImages("himalaya-hand-knotted-wool-rug", "Himalaya Hand-Knotted Wool Rug"),
    variants: rugVariants("himalaya-hand-knotted-wool-rug", [799900, 1499900, 2699900], [899900, 1699900, null], [5, 4, 2]),
  },
  {
    name: "Pashmina Feel Wool Rug",
    slug: "pashmina-feel-wool-rug",
    collectionSlug: "handwoven-wool-rugs",
    shortDescription: "Fine-count wool with an unusually soft hand.",
    description:
      "Woven from fine-count wool yarn for a smoother, softer surface than typical floor wool. A quiet solid with a thin tonal border. Sample product — replace from admin.",
    material: "Wool",
    weaveType: "HANDWOVEN",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Oatmeal"],
    tags: ["wool", "soft", "solid"],
    careInstructions: "Vacuum gently; keep out of prolonged direct sunlight.",
    weightGrams: 9800,
    isFeatured: false,
    isNew: true,
    images: productImages("pashmina-feel-wool-rug", "Pashmina Feel Wool Rug"),
    variants: rugVariants("pashmina-feel-wool-rug", [649900, 1199900, 2199900], [null, 1349900, null], [6, 3, 3]),
  },
  {
    name: "Gulmohar Wool Rug",
    slug: "gulmohar-wool-rug",
    collectionSlug: "handwoven-wool-rugs",
    shortDescription: "Hand-tufted wool with a scattered blossom field.",
    description:
      "Hand-tufted wool rug with a loose blossom field in madder red and ochre on cream. Tufted pile gives crisp pattern edges at a friendlier price than knotting. Sample product — replace from admin.",
    material: "Wool",
    weaveType: "HAND_TUFTED",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Cream", "Madder Red", "Ochre"],
    tags: ["wool", "floral", "hand-tufted"],
    careInstructions: "Vacuum weekly; blot spills immediately; professional clean for stains.",
    weightGrams: 11000,
    isFeatured: true,
    isNew: false,
    images: productImages("gulmohar-wool-rug", "Gulmohar Wool Rug"),
    variants: rugVariants("gulmohar-wool-rug", [549900, 999900, 1899900], [649900, null, null], [4, 6, 0]),
  },

  // ---------- Jute Rugs ----------
  {
    name: "Kaalika Braided Jute Rug",
    slug: "kaalika-braided-jute-rug",
    collectionSlug: "jute-rugs",
    shortDescription: "Chunky braided jute, round and honest.",
    description:
      "Thick jute rope braided by hand into a round rug. Slight colour variation between batches is the nature of the fibre. Best in dry, low-traffic rooms. Sample product — replace from admin.",
    material: "Jute",
    weaveType: "OTHER",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Golden Brown"],
    tags: ["jute", "braided", "round"],
    careInstructions: "Vacuum low suction; do not wet; spot clean with dry powder.",
    weightGrams: 5600,
    isFeatured: false,
    isNew: false,
    images: productImages("kaalika-braided-jute-rug", "Kaalika Braided Jute Rug"),
    variants: singleVariant("kaalika-braided-jute-rug", "4 ft round", 399900, null, 9),
  },
  {
    name: "Sona Woven Jute Rug",
    slug: "sona-woven-jute-rug",
    collectionSlug: "jute-rugs",
    shortDescription: "Flat-woven jute with herringbone structure.",
    description:
      "Flat-woven jute in a herringbone structure — thin enough for doors, tough enough for entries. Reversible for even wear. Sample product — replace from admin.",
    material: "Jute",
    weaveType: "FLATWEAVE",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Golden Brown", "Natural"],
    tags: ["jute", "herringbone", "entryway"],
    careInstructions: "Shake out or vacuum low suction; keep dry.",
    weightGrams: 4100,
    isFeatured: false,
    isNew: true,
    images: productImages("sona-woven-jute-rug", "Sona Woven Jute Rug"),
    variants: rugVariants("sona-woven-jute-rug", [179900, 319900, 589900], [219900, null, null], [12, 8, 0]),
  },
  {
    name: "Mitti Jute & Cotton Rug",
    slug: "mitti-jute-cotton-rug",
    collectionSlug: "jute-rugs",
    shortDescription: "Jute warp with soft cotton weft stripes.",
    description:
      "A gentler jute rug: cotton weft in wide stripes over a jute base, so it feels softer underfoot while keeping the earthy grid. Sample product — replace from admin.",
    material: "Jute & Cotton",
    weaveType: "HANDWOVEN",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Natural", "Terracotta"],
    tags: ["jute", "cotton", "stripes"],
    careInstructions: "Spot clean with damp cloth; do not soak.",
    weightGrams: 3800,
    isFeatured: true,
    isNew: false,
    images: productImages("mitti-jute-cotton-rug", "Mitti Jute & Cotton Rug"),
    variants: rugVariants("mitti-jute-cotton-rug", [229900, 399900, 689900], [null, 459900, null], [6, 5, 4]),
  },

  // ---------- Kilim Rugs ----------
  {
    name: "Sikri Geometric Kilim",
    slug: "sikri-geometric-kilim",
    collectionSlug: "kilim-rugs",
    shortDescription: "Flatweave kilim with stepped diamond motifs.",
    description:
      "A classic flatweave kilim with stepped diamond guls in madder and indigo. Reversible, lightweight, and thin enough to layer over larger rugs. Sample product — replace from admin.",
    material: "Wool",
    weaveType: "FLATWEAVE",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Madder Red", "Indigo", "Ivory"],
    tags: ["kilim", "geometric", "reversible"],
    careInstructions: "Vacuum low suction; rotate seasonally; professional clean when soiled.",
    weightGrams: 5200,
    isFeatured: true,
    isNew: false,
    images: productImages("sikri-geometric-kilim", "Sikri Geometric Kilim"),
    variants: rugVariants("sikri-geometric-kilim", [349900, 649900, 1199900], [399900, null, null], [5, 4, 3]),
  },
  {
    name: "Neelam Indigo Kilim",
    slug: "neelam-indigo-kilim",
    collectionSlug: "kilim-rugs",
    shortDescription: "Indigo-ground kilim with ivory stepped borders.",
    description:
      "Woven on an indigo ground with ivory stepped borders and fine zigzag detailing at each end. A calm kilim that reads almost solid from across the room. Sample product — replace from admin.",
    material: "Wool",
    weaveType: "FLATWEAVE",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Indigo", "Ivory"],
    tags: ["kilim", "indigo", "minimal"],
    careInstructions: "Vacuum low suction; avoid prolonged direct sunlight.",
    weightGrams: 5000,
    isFeatured: false,
    isNew: true,
    images: productImages("neelam-indigo-kilim", "Neelam Indigo Kilim"),
    variants: rugVariants("neelam-indigo-kilim", [329900, 599900, 1099900], [null, null, null], [0, 6, 4]),
  },
  {
    name: "Chandan Prayer Kilim",
    slug: "chandan-prayer-kilim",
    collectionSlug: "kilim-rugs",
    shortDescription: "Small kilim with a mihrab field, for quiet corners.",
    description:
      "A small-format kilim woven with a simple mihrab arch field and a comb fringe. Suitable as a prayer rug or a narrow runner accent. Sample product — replace from admin.",
    material: "Wool",
    weaveType: "FLATWEAVE",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Sandalwood", "Ivory"],
    tags: ["kilim", "prayer", "small"],
    careInstructions: "Shake out after use; roll (do not fold) for storage.",
    weightGrams: 1200,
    isFeatured: false,
    isNew: false,
    images: productImages("chandan-prayer-kilim", "Chandan Prayer Kilim"),
    variants: singleVariant("chandan-prayer-kilim", "2.5 x 4 ft", 149900, 179900, 15),
  },

  // ---------- Playful Wool Rugs (kids) ----------
  {
    name: "Bhalu Bear-Shaped Wool Rug",
    slug: "bhalu-bear-shaped-wool-rug",
    collectionSlug: "playful-wool-rugs",
    shortDescription: "Hand-tufted bear silhouette for a child's floor.",
    description:
      "A hand-tufted wool rug cut into a friendly bear silhouette, with soft sculpted edges. Natural wool dyes, no harsh chemical softeners. Sample product — replace from admin.",
    material: "Wool",
    weaveType: "HAND_TUFTED",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Honey Brown", "Cream"],
    tags: ["kids", "animal", "hand-tufted"],
    careInstructions: "Vacuum low suction; blot spills; keep away from open heat.",
    weightGrams: 2600,
    isFeatured: true,
    isNew: false,
    images: productImages("bhalu-bear-shaped-wool-rug", "Bhalu Bear-Shaped Wool Rug"),
    variants: singleVariant("bhalu-bear-shaped-wool-rug", "3.5 x 4.5 ft", 449900, null, 6),
  },
  {
    name: "Ghodi Horse-Shaped Wool Rug",
    slug: "ghodi-horse-shaped-wool-rug",
    collectionSlug: "playful-wool-rugs",
    shortDescription: "A galloping horse silhouette in soft wool.",
    description:
      "Hand-tufted wool rug in a horse silhouette with a mane picked out in longer pile. Rounded corners throughout so no sharp edges on the nursery floor. Sample product — replace from admin.",
    material: "Wool",
    weaveType: "HAND_TUFTED",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Dapple Grey", "Cream"],
    tags: ["kids", "animal", "nursery"],
    careInstructions: "Vacuum low suction; spot clean with mild soap.",
    weightGrams: 2400,
    isFeatured: false,
    isNew: true,
    images: productImages("ghodi-horse-shaped-wool-rug", "Ghodi Horse-Shaped Wool Rug"),
    variants: singleVariant("ghodi-horse-shaped-wool-rug", "3.5 x 5 ft", 479900, 529900, 4),
  },
  {
    name: "Rangoli Round Kids Rug",
    slug: "rangoli-round-kids-rug",
    collectionSlug: "playful-wool-rugs",
    shortDescription: "Round rug with a simple rangoli ring pattern.",
    description:
      "A round hand-tufted rug with concentric rangoli rings in cheerful but softened tones. Dense enough for playtime on hard floors. Sample product — replace from admin.",
    material: "Wool",
    weaveType: "HAND_TUFTED",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Marigold", "Rose", "Sky"],
    tags: ["kids", "round", "rangoli"],
    careInstructions: "Vacuum low suction; rotate for even wear.",
    weightGrams: 3100,
    isFeatured: false,
    isNew: false,
    images: productImages("rangoli-round-kids-rug", "Rangoli Round Kids Rug"),
    variants: singleVariant("rangoli-round-kids-rug", "4 ft round", 399900, null, 8),
  },

  // ---------- Wooden Crafts ----------
  {
    name: "Aranya Mango Wood Bowl",
    slug: "aranya-mango-wood-bowl",
    collectionSlug: "wooden-crafts",
    shortDescription: "Turned mango wood bowl, food-safe wax finish.",
    description:
      "Turned from a single block of seasoned mango wood and finished with food-safe natural wax. Grain varies piece to piece. Sample product — replace from admin.",
    material: "Mango Wood",
    weaveType: "OTHER",
    origin: "Saharanpur, Uttar Pradesh",
    colors: ["Honey Brown"],
    tags: ["wood", "kitchen", "hand-turned"],
    careInstructions: "Hand wash and dry immediately; re-wax occasionally.",
    weightGrams: 700,
    isFeatured: false,
    isNew: false,
    images: productImages("aranya-mango-wood-bowl", "Aranya Mango Wood Bowl"),
    variants: singleVariant("aranya-mango-wood-bowl", "20 cm", 129900, null, 18),
  },
  {
    name: "Vriksh Carved Teak Panel",
    slug: "vriksh-carved-teak-panel",
    collectionSlug: "wooden-crafts",
    shortDescription: "Hand-carved teak tree-of-life wall panel.",
    description:
      "A tree-of-life panel carved in relief on solid teak by a Saharanpur carving family. Arrives with a recessed hanging channel. Sample product — replace from admin.",
    material: "Teak Wood",
    weaveType: "OTHER",
    origin: "Saharanpur, Uttar Pradesh",
    colors: ["Warm Brown"],
    tags: ["wood", "carved", "wall"],
    careInstructions: "Dust with dry cloth; keep away from damp walls.",
    weightGrams: 3400,
    isFeatured: true,
    isNew: false,
    images: productImages("vriksh-carved-teak-panel", "Vriksh Carved Teak Panel"),
    variants: singleVariant("vriksh-carved-teak-panel", "60 x 90 cm", 449900, 499900, 5),
  },
  {
    name: "Kaan Teak Candle Stands (Pair)",
    slug: "kaan-teak-candle-stands",
    collectionSlug: "wooden-crafts",
    shortDescription: "Pair of turned teak stands for pillar candles.",
    description:
      "Two turned teak candle stands in graduated heights, sanded smooth and finished with natural oil. Sized for standard pillar candles. Sample product — replace from admin.",
    material: "Teak Wood",
    weaveType: "OTHER",
    origin: "Saharanpur, Uttar Pradesh",
    colors: ["Warm Brown"],
    tags: ["wood", "candle", "pair"],
    careInstructions: "Wipe with dry cloth; oil once a year.",
    weightGrams: 900,
    isFeatured: false,
    isNew: true,
    images: productImages("kaan-teak-candle-stands", "Kaan Teak Candle Stands"),
    variants: singleVariant("kaan-teak-candle-stands", "Pair, 15 & 20 cm", 99900, null, 12),
  },

  // ---------- Brass Handicrafts ----------
  {
    name: "Deepika Cast Brass Diya Set",
    slug: "deepika-cast-brass-diya-set",
    collectionSlug: "brass-handicrafts",
    shortDescription: "Set of five cast brass lamps, polished by hand.",
    description:
      "Five cast brass diyas with steady bases and a warm hand-polish that will patina gracefully with use. Arrives in a protective cloth wrap. Sample product — replace from admin.",
    material: "Brass",
    weaveType: "OTHER",
    origin: "Moradabad, Uttar Pradesh",
    colors: ["Brass Gold"],
    tags: ["brass", "diya", "festive"],
    careInstructions: "Wipe with dry cloth; use brass polish to restore shine.",
    weightGrams: 850,
    isFeatured: false,
    isNew: false,
    images: productImages("deepika-cast-brass-diya-set", "Deepika Cast Brass Diya Set"),
    variants: singleVariant("deepika-cast-brass-diya-set", "Set of 5", 79900, 99900, 20),
  },
  {
    name: "Nadi Engraved Brass Vase",
    slug: "nadi-engraved-brass-vase",
    collectionSlug: "brass-handicrafts",
    shortDescription: "Hand-engraved brass vase with river motif.",
    description:
      "A brass vase hand-engraved with a flowing river motif around the shoulder. Sealed inside for fresh flowers. Sample product — replace from admin.",
    material: "Brass",
    weaveType: "OTHER",
    origin: "Moradabad, Uttar Pradesh",
    colors: ["Brass Gold"],
    tags: ["brass", "vase", "engraved"],
    careInstructions: "Rinse and dry after use with water; polish externally as needed.",
    weightGrams: 1100,
    isFeatured: true,
    isNew: false,
    images: productImages("nadi-engraved-brass-vase", "Nadi Engraved Brass Vase"),
    variants: singleVariant("nadi-engraved-brass-vase", "24 cm", 189900, null, 7),
  },
  {
    name: "Surya Brass Wall Disc",
    slug: "surya-brass-wall-disc",
    collectionSlug: "brass-handicrafts",
    shortDescription: "Repoussé sun disc in polished brass.",
    description:
      "A repoussé-worked brass sun disc with radiating rays, raised by hand from a single sheet. Hangs from an integrated loop. Sample product — replace from admin.",
    material: "Brass",
    weaveType: "OTHER",
    origin: "Moradabad, Uttar Pradesh",
    colors: ["Brass Gold"],
    tags: ["brass", "wall", "repousse"],
    careInstructions: "Dust with dry cloth; avoid abrasive cleaners.",
    weightGrams: 1500,
    isFeatured: false,
    isNew: false,
    images: productImages("surya-brass-wall-disc", "Surya Brass Wall Disc"),
    variants: singleVariant("surya-brass-wall-disc", "30 cm", 159900, null, 0),
  },

  // ---------- Wall Hanging ----------
  {
    name: "Megha Macramé Wall Hanging",
    slug: "megha-macrame-wall-hanging",
    collectionSlug: "wall-hanging",
    shortDescription: "Cotton macramé on a teak dowel.",
    description:
      "Hand-knotted cotton macramé in a cloud-like cluster pattern, hung from a turned teak dowel. Sample product — replace from admin.",
    material: "Cotton",
    weaveType: "OTHER",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Ivory"],
    tags: ["macrame", "wall", "cotton"],
    careInstructions: "Shake dust out; steam to relax folds.",
    weightGrams: 600,
    isFeatured: false,
    isNew: true,
    images: productImages("megha-macrame-wall-hanging", "Megha Macramé Wall Hanging"),
    variants: singleVariant("megha-macrame-wall-hanging", "45 x 70 cm", 129900, null, 10),
  },
  {
    name: "Katha Woven Wall Panel",
    slug: "katha-woven-wall-panel",
    collectionSlug: "wall-hanging",
    shortDescription: "Tapestry-woven panel with a story stripe.",
    description:
      "A small tapestry woven on a vertical loom with one bold narrative stripe in madder red — each weaver chooses where the stripe falls, so no two match. Sample product — replace from admin.",
    material: "Wool",
    weaveType: "HANDWOVEN",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Ivory", "Madder Red"],
    tags: ["tapestry", "wall", "one-of-a-kind"],
    careInstructions: "Dust gently; dry clean only.",
    weightGrams: 900,
    isFeatured: true,
    isNew: false,
    images: productImages("katha-woven-wall-panel", "Katha Woven Wall Panel"),
    variants: singleVariant("katha-woven-wall-panel", "60 x 90 cm", 249900, 289900, 6),
  },
  {
    name: "Jharokha Embroidered Hanging",
    slug: "jharokha-embroidered-hanging",
    collectionSlug: "wall-hanging",
    shortDescription: "Mirror-work embroidered wall hanging.",
    description:
      "An embroidered hanging with small mirror work in an arch (jharokha) layout, backed with cotton and finished with a rod pocket. Sample product — replace from admin.",
    material: "Cotton",
    weaveType: "OTHER",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Turmeric", "Madder Red"],
    tags: ["embroidery", "mirror-work", "wall"],
    careInstructions: "Spot clean only; do not machine wash (mirrors).",
    weightGrams: 700,
    isFeatured: false,
    isNew: false,
    images: productImages("jharokha-embroidered-hanging", "Jharokha Embroidered Hanging"),
    variants: singleVariant("jharokha-embroidered-hanging", "75 x 110 cm", 199900, null, 8),
  },

  // ---------- Kitchen & Dining ----------
  {
    name: "Bhoj Block-Print Table Runner",
    slug: "bhoj-block-print-table-runner",
    collectionSlug: "kitchen-dining",
    shortDescription: "Hand block-printed cotton table runner.",
    description:
      "A cotton runner block-printed by hand with a modest paisley border — slight print irregularities are the signature of the block. Sample product — replace from admin.",
    material: "Cotton",
    weaveType: "OTHER",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Indigo", "Ivory"],
    tags: ["table linen", "block print", "dining"],
    careInstructions: "Machine wash cold separately for first few washes.",
    weightGrams: 300,
    isFeatured: false,
    isNew: false,
    images: productImages("bhoj-block-print-table-runner", "Bhoj Block-Print Table Runner"),
    variants: singleVariant("bhoj-block-print-table-runner", "35 x 180 cm", 59900, 74900, 25),
  },
  {
    name: "Annada Woven Napkin Set",
    slug: "annada-woven-napkin-set",
    collectionSlug: "kitchen-dining",
    shortDescription: "Set of four handwoven cotton napkins.",
    description:
      "Four handwoven cotton napkins with a fine tonal check and hand-knotted fringes. Softens with every wash. Sample product — replace from admin.",
    material: "Cotton",
    weaveType: "HANDWOVEN",
    origin: "Bhadohi, Uttar Pradesh",
    colors: ["Sage", "Ivory"],
    tags: ["napkins", "handwoven", "set"],
    careInstructions: "Machine wash warm; line dry.",
    weightGrams: 350,
    isFeatured: false,
    isNew: true,
    images: productImages("annada-woven-napkin-set", "Annada Woven Napkin Set"),
    variants: singleVariant("annada-woven-napkin-set", "Set of 4, 45 cm", 49900, null, 30),
  },
  {
    name: "Chai Brass Serving Tray",
    slug: "chai-brass-serving-tray",
    collectionSlug: "kitchen-dining",
    shortDescription: "Engraved brass tray for chai and small plates.",
    description:
      "A rounded brass tray with a delicate engraved rim and lacquered interior to slow tarnish. Sized for four cups and a small snack plate. Sample product — replace from admin.",
    material: "Brass",
    weaveType: "OTHER",
    origin: "Moradabad, Uttar Pradesh",
    colors: ["Brass Gold"],
    tags: ["brass", "tray", "serving"],
    careInstructions: "Hand wash, dry immediately; do not use in oven.",
    weightGrams: 950,
    isFeatured: true,
    isNew: false,
    images: productImages("chai-brass-serving-tray", "Chai Brass Serving Tray"),
    variants: singleVariant("chai-brass-serving-tray", "32 cm", 139900, 159900, 9),
  },
];

/** Collections enriched with their sample products (for static previews). */
export function sampleProductsByCollection(slug: string): SampleProduct[] {
  return SAMPLE_PRODUCTS.filter((p) => p.collectionSlug === slug);
}

export function sampleCollectionSeeds(): CollectionSeed[] {
  return COLLECTION_SEEDS;
}

/** Distinct filter values across the sample catalogue (Phase 1 static filters). */
export function sampleFilterFacets() {
  const materials = [...new Set(SAMPLE_PRODUCTS.map((p) => p.material))].sort();
  const colors = [...new Set(SAMPLE_PRODUCTS.flatMap((p) => p.colors))].sort();
  const weaves = [...new Set(SAMPLE_PRODUCTS.map((p) => p.weaveType))].sort();
  return { materials, colors, weaves };
}
