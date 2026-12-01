import "server-only";

import type { TableRow } from "@/lib/appwrite/tables";

/**
 * Typed views + mappers for every Appwrite table. The mapped types mirror the
 * previous Prisma models field-for-field (camelCase names, Date objects for
 * timestamps, parsed JSON for the former Json columns), so storefront and
 * admin code keeps working unchanged.
 *
 * JSON columns (shippingAddress, rawPayload, diff, site_settings.value) are
 * stored as serialized TEXT in Appwrite (it has no JSON column type) and
 * parsed here. A malformed payload maps to null — read paths never crash on
 * legacy data.
 */

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}
function nstr(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}
function num(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}
function nnum(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function bool(v: unknown, fallback = false): boolean {
  return typeof v === "boolean" ? v : fallback;
}
function strArr(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}
function date(v: unknown): Date | null {
  if (typeof v !== "string" || v === "") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}
function dateReq(v: unknown): Date {
  return date(v) ?? new Date(0);
}
function json<T>(v: unknown): T | null {
  if (v == null) return null;
  if (typeof v !== "string") return (v as T) ?? null;
  try {
    return JSON.parse(v) as T;
  } catch {
    return null;
  }
}
export function jsonText(v: unknown): string {
  return v === undefined || v === null ? "" : JSON.stringify(v);
}

// ===== Accounts =====

export type Profile = {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  defaultPincode: string | null;
  role: "CUSTOMER" | "ADMIN";
  createdAt: Date;
  updatedAt: Date;
};

export function mapProfile(r: TableRow): Profile {
  return {
    id: r.$id,
    email: str(r.email),
    name: nstr(r.name),
    phone: nstr(r.phone),
    defaultPincode: nstr(r.defaultPincode),
    role: r.role === "ADMIN" ? "ADMIN" : "CUSTOMER",
    createdAt: dateReq(r.$createdAt),
    updatedAt: dateReq(r.$updatedAt),
  };
}

export type Address = {
  id: string;
  profileId: string;
  name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  country: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export function mapAddress(r: TableRow): Address {
  return {
    id: r.$id,
    profileId: str(r.profileId),
    name: str(r.name),
    phone: str(r.phone),
    line1: str(r.line1),
    line2: nstr(r.line2),
    city: str(r.city),
    state: str(r.state),
    pincode: str(r.pincode),
    country: str(r.country) || "India",
    isDefault: bool(r.isDefault),
    createdAt: dateReq(r.$createdAt),
    updatedAt: dateReq(r.$updatedAt),
  };
}

// ===== Catalogue =====

export type Collection = {
  id: string;
  name: string;
  slug: string;
  group: "RUGS" | "HANDICRAFTS";
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  seoNoindex: boolean;
  ogImage: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export function mapCollection(r: TableRow): Collection {
  return {
    id: r.$id,
    name: str(r.name),
    slug: str(r.slug),
    group: r.group === "HANDICRAFTS" ? "HANDICRAFTS" : "RUGS",
    description: nstr(r.description),
    imageUrl: nstr(r.imageUrl),
    sortOrder: num(r.sortOrder),
    isActive: bool(r.isActive, true),
    seoTitle: nstr(r.seoTitle),
    seoDescription: nstr(r.seoDescription),
    seoNoindex: bool(r.seoNoindex),
    ogImage: nstr(r.ogImage),
    createdAt: dateReq(r.$createdAt),
    updatedAt: dateReq(r.$updatedAt),
  };
}

export type WeaveType = "HAND_KNOTTED" | "HANDWOVEN" | "HAND_TUFTED" | "FLATWEAVE" | "OTHER";

export type Product = {
  id: string;
  name: string;
  slug: string;
  collectionId: string;
  shortDescription: string | null;
  description: string | null;
  material: string | null;
  weaveType: WeaveType;
  origin: string | null;
  colors: string[];
  tags: string[];
  careInstructions: string | null;
  weightGrams: number;
  isActive: boolean;
  isFeatured: boolean;
  isNew: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  seoNoindex: boolean;
  ogImage: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

const WEAVES: WeaveType[] = ["HAND_KNOTTED", "HANDWOVEN", "HAND_TUFTED", "FLATWEAVE", "OTHER"];

export function mapProduct(r: TableRow): Product {
  return {
    id: r.$id,
    name: str(r.name),
    slug: str(r.slug),
    collectionId: str(r.collectionId),
    shortDescription: nstr(r.shortDescription),
    description: nstr(r.description),
    material: nstr(r.material),
    weaveType: WEAVES.includes(r.weaveType as WeaveType) ? (r.weaveType as WeaveType) : "OTHER",
    origin: nstr(r.origin),
    colors: strArr(r.colors),
    tags: strArr(r.tags),
    careInstructions: nstr(r.careInstructions),
    weightGrams: num(r.weightGrams),
    isActive: bool(r.isActive, true),
    isFeatured: bool(r.isFeatured),
    isNew: bool(r.isNew),
    seoTitle: nstr(r.seoTitle),
    seoDescription: nstr(r.seoDescription),
    seoNoindex: bool(r.seoNoindex),
    ogImage: nstr(r.ogImage),
    archivedAt: date(r.archivedAt),
    createdAt: dateReq(r.$createdAt),
    updatedAt: dateReq(r.$updatedAt),
  };
}

export type ProductVariant = {
  id: string;
  productId: string;
  sku: string;
  label: string;
  widthCm: number;
  lengthCm: number;
  pricePaise: number;
  compareAtPaise: number | null;
  stock: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export function mapVariant(r: TableRow): ProductVariant {
  return {
    id: r.$id,
    productId: str(r.productId),
    sku: str(r.sku),
    label: str(r.label),
    widthCm: num(r.widthCm),
    lengthCm: num(r.lengthCm),
    pricePaise: num(r.pricePaise),
    compareAtPaise: nnum(r.compareAtPaise),
    stock: num(r.stock),
    isActive: bool(r.isActive, true),
    createdAt: dateReq(r.$createdAt),
    updatedAt: dateReq(r.$updatedAt),
  };
}

export type ProductImage = {
  id: string;
  productId: string;
  url: string;
  alt: string;
  sortOrder: number;
  isPrimary: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export function mapImage(r: TableRow): ProductImage {
  return {
    id: r.$id,
    productId: str(r.productId),
    url: str(r.url),
    alt: str(r.alt),
    sortOrder: num(r.sortOrder),
    isPrimary: bool(r.isPrimary),
    createdAt: dateReq(r.$createdAt),
    updatedAt: dateReq(r.$updatedAt),
  };
}

// ===== Cart & wishlist =====

export type Cart = { id: string; profileId: string; createdAt: Date; updatedAt: Date };

export function mapCart(r: TableRow): Cart {
  return { id: r.$id, profileId: str(r.profileId), createdAt: dateReq(r.$createdAt), updatedAt: dateReq(r.$updatedAt) };
}

export type CartItem = { id: string; cartId: string; variantId: string; quantity: number; createdAt: Date; updatedAt: Date };

export function mapCartItem(r: TableRow): CartItem {
  return {
    id: r.$id,
    cartId: str(r.cartId),
    variantId: str(r.variantId),
    quantity: num(r.quantity, 1),
    createdAt: dateReq(r.$createdAt),
    updatedAt: dateReq(r.$updatedAt),
  };
}

export type WishlistItem = { id: string; profileId: string; productId: string; createdAt: Date };

export function mapWishlistItem(r: TableRow): WishlistItem {
  return { id: r.$id, profileId: str(r.profileId), productId: str(r.productId), createdAt: dateReq(r.$createdAt) };
}

// ===== Orders =====

export type OrderAddress = {
  name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  country: string;
};

export type Order = {
  id: string;
  orderNumber: string;
  profileId: string | null;
  email: string;
  phone: string;
  shippingAddress: OrderAddress;
  subtotalPaise: number;
  shippingPaise: number;
  discountPaise: number;
  totalPaise: number;
  advancePaise: number | null;
  balanceDuePaise: number | null;
  reservationExpiresAt: Date | null;
  stockReleasedAt: Date | null;
  paymentMethod: "UPI" | "COD";
  paymentStatus: "PENDING" | "PAID" | "PARTIALLY_PAID" | "FAILED" | "REFUNDED";
  status:
    | "PENDING_PAYMENT"
    | "CONFIRMED"
    | "PROCESSING"
    | "SHIPPED"
    | "DELIVERED"
    | "CANCELLED"
    | "RETURN_REQUESTED"
    | "RETURNED";
  couponCode: string | null;
  trackingNumber: string | null;
  courierName: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export function mapOrder(r: TableRow): Order {
  return {
    id: r.$id,
    orderNumber: str(r.orderNumber),
    profileId: nstr(r.profileId),
    email: str(r.email),
    phone: str(r.phone),
    shippingAddress:
      json<OrderAddress>(r.shippingAddress) ??
      ({ name: "", phone: "", line1: "", line2: null, city: "", state: "", pincode: "", country: "India" } satisfies OrderAddress),
    subtotalPaise: num(r.subtotalPaise),
    shippingPaise: num(r.shippingPaise),
    discountPaise: num(r.discountPaise),
    totalPaise: num(r.totalPaise),
    advancePaise: nnum(r.advancePaise),
    balanceDuePaise: nnum(r.balanceDuePaise),
    reservationExpiresAt: date(r.reservationExpiresAt),
    stockReleasedAt: date(r.stockReleasedAt),
    paymentMethod: r.paymentMethod === "COD" ? "COD" : "UPI",
    paymentStatus: (["PENDING", "PAID", "PARTIALLY_PAID", "FAILED", "REFUNDED"].includes(r.paymentStatus as string)
      ? r.paymentStatus
      : "PENDING") as Order["paymentStatus"],
    status: ([
      "PENDING_PAYMENT", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED",
      "CANCELLED", "RETURN_REQUESTED", "RETURNED",
    ].includes(r.status as string)
      ? r.status
      : "PENDING_PAYMENT") as Order["status"],
    couponCode: nstr(r.couponCode),
    trackingNumber: nstr(r.trackingNumber),
    courierName: nstr(r.courierName),
    notes: nstr(r.notes),
    createdAt: dateReq(r.$createdAt),
    updatedAt: dateReq(r.$updatedAt),
  };
}

export type OrderItem = {
  id: string;
  orderId: string;
  variantId: string | null;
  productName: string;
  variantLabel: string;
  imageUrl: string | null;
  unitPricePaise: number;
  quantity: number;
  createdAt: Date;
};

export function mapOrderItem(r: TableRow): OrderItem {
  return {
    id: r.$id,
    orderId: str(r.orderId),
    variantId: nstr(r.variantId),
    productName: str(r.productName),
    variantLabel: str(r.variantLabel),
    imageUrl: nstr(r.imageUrl),
    unitPricePaise: num(r.unitPricePaise),
    quantity: num(r.quantity, 1),
    createdAt: dateReq(r.$createdAt),
  };
}

export type PaymentRecordStatus = "CREATED" | "CAPTURED" | "FAILED" | "EXPIRED" | "REFUNDED";

export type Payment = {
  id: string;
  orderId: string;
  famOrderId: string | null;
  utr: string | null;
  senderName: string | null;
  amountPaise: number;
  status: PaymentRecordStatus;
  rawPayload: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
};

export function mapPayment(r: TableRow): Payment {
  return {
    id: r.$id,
    orderId: str(r.orderId),
    famOrderId: nstr(r.famOrderId),
    utr: nstr(r.utr),
    senderName: nstr(r.senderName),
    amountPaise: num(r.amountPaise),
    status: (["CREATED", "CAPTURED", "FAILED", "EXPIRED", "REFUNDED"].includes(r.status as string)
      ? r.status
      : "CREATED") as PaymentRecordStatus,
    rawPayload: json<Record<string, unknown>>(r.rawPayload),
    createdAt: dateReq(r.$createdAt),
    updatedAt: dateReq(r.$updatedAt),
  };
}

export type OrderEvent = {
  id: string;
  orderId: string;
  status: Order["status"];
  note: string | null;
  createdByAdminId: string | null;
  createdAt: Date;
};

export function mapOrderEvent(r: TableRow): OrderEvent {
  return {
    id: r.$id,
    orderId: str(r.orderId),
    status: (r.status as Order["status"]) ?? "PENDING_PAYMENT",
    note: nstr(r.note),
    createdByAdminId: nstr(r.createdByAdminId),
    createdAt: dateReq(r.$createdAt),
  };
}

// ===== Reviews =====

export type Review = {
  id: string;
  productId: string;
  profileId: string;
  rating: number;
  title: string | null;
  body: string | null;
  photos: string[];
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: Date;
  updatedAt: Date;
};

export function mapReview(r: TableRow): Review {
  return {
    id: r.$id,
    productId: str(r.productId),
    profileId: str(r.profileId),
    rating: num(r.rating, 5),
    title: nstr(r.title),
    body: nstr(r.body),
    photos: strArr(r.photos),
    status: (["PENDING", "APPROVED", "REJECTED"].includes(r.status as string) ? r.status : "PENDING") as Review["status"],
    createdAt: dateReq(r.$createdAt),
    updatedAt: dateReq(r.$updatedAt),
  };
}

// ===== Coupons =====

export type Coupon = {
  id: string;
  code: string;
  type: "PERCENT" | "FLAT";
  value: number;
  minOrderPaise: number;
  maxDiscountPaise: number | null;
  usageLimit: number | null;
  usedCount: number;
  startsAt: Date | null;
  expiresAt: Date | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export function mapCoupon(r: TableRow): Coupon {
  return {
    id: r.$id,
    code: str(r.code),
    type: r.type === "FLAT" ? "FLAT" : "PERCENT",
    value: num(r.value),
    minOrderPaise: num(r.minOrderPaise),
    maxDiscountPaise: nnum(r.maxDiscountPaise),
    usageLimit: nnum(r.usageLimit),
    usedCount: num(r.usedCount),
    startsAt: date(r.startsAt),
    expiresAt: date(r.expiresAt),
    isActive: bool(r.isActive, true),
    createdAt: dateReq(r.$createdAt),
    updatedAt: dateReq(r.$updatedAt),
  };
}

// ===== Enquiries =====

export type Enquiry = {
  id: string;
  type: "CUSTOM_ORDER" | "WHOLESALE" | "CONTACT";
  name: string;
  email: string;
  phone: string | null;
  message: string;
  desiredSize: string | null;
  attachments: string[];
  status: "NEW" | "IN_PROGRESS" | "CLOSED";
  createdAt: Date;
  updatedAt: Date;
};

export function mapEnquiry(r: TableRow): Enquiry {
  return {
    id: r.$id,
    type: (["CUSTOM_ORDER", "WHOLESALE", "CONTACT"].includes(r.type as string) ? r.type : "CONTACT") as Enquiry["type"],
    name: str(r.name),
    email: str(r.email),
    phone: nstr(r.phone),
    message: str(r.message),
    desiredSize: nstr(r.desiredSize),
    attachments: strArr(r.attachments),
    status: (["NEW", "IN_PROGRESS", "CLOSED"].includes(r.status as string) ? r.status : "NEW") as Enquiry["status"],
    createdAt: dateReq(r.$createdAt),
    updatedAt: dateReq(r.$updatedAt),
  };
}

// ===== Content =====

export type BlogPost = {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  body: string;
  coverImage: string | null;
  published: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  seoNoindex: boolean;
  ogImage: string | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export function mapBlogPost(r: TableRow): BlogPost {
  return {
    id: r.$id,
    title: str(r.title),
    slug: str(r.slug),
    excerpt: nstr(r.excerpt),
    body: str(r.body),
    coverImage: nstr(r.coverImage),
    published: bool(r.published),
    seoTitle: nstr(r.seoTitle),
    seoDescription: nstr(r.seoDescription),
    seoNoindex: bool(r.seoNoindex),
    ogImage: nstr(r.ogImage),
    publishedAt: date(r.publishedAt),
    createdAt: dateReq(r.$createdAt),
    updatedAt: dateReq(r.$updatedAt),
  };
}

export type SitePage = {
  id: string;
  title: string;
  slug: string;
  body: string;
  seoTitle: string | null;
  seoDescription: string | null;
  seoNoindex: boolean;
  ogImage: string | null;
  published: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export function mapSitePage(r: TableRow): SitePage {
  return {
    id: r.$id,
    title: str(r.title),
    slug: str(r.slug),
    body: str(r.body),
    seoTitle: nstr(r.seoTitle),
    seoDescription: nstr(r.seoDescription),
    seoNoindex: bool(r.seoNoindex),
    ogImage: nstr(r.ogImage),
    published: bool(r.published, true),
    createdAt: dateReq(r.$createdAt),
    updatedAt: dateReq(r.$updatedAt),
  };
}

export type SiteSettingRow = { key: string; value: unknown; updatedAt: Date };

export function mapSiteSetting(r: TableRow): SiteSettingRow {
  return { key: r.$id, value: json<unknown>(r.value), updatedAt: dateReq(r.$updatedAt) };
}

// ===== Slug redirects =====

export type SlugRedirect = {
  id: string;
  fromSlug: string;
  entityType: "PRODUCT" | "COLLECTION" | "PAGE" | "POST";
  toSlug: string;
  createdAt: Date;
};

export function mapSlugRedirect(r: TableRow): SlugRedirect {
  return {
    id: r.$id,
    fromSlug: str(r.fromSlug),
    entityType: str(r.entityType) as SlugRedirect["entityType"],
    toSlug: str(r.toSlug),
    createdAt: dateReq(r.$createdAt),
  };
}

// ===== Audit & rate limiting =====

export type AuditLog = {
  id: string;
  actorProfileId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  diff: Record<string, unknown> | null;
  createdAt: Date;
};

export function mapAuditLog(r: TableRow): AuditLog {
  return {
    id: r.$id,
    actorProfileId: nstr(r.actorProfileId),
    action: str(r.action),
    entityType: str(r.entityType),
    entityId: str(r.entityId),
    diff: json<Record<string, unknown>>(r.diff),
    createdAt: dateReq(r.$createdAt),
  };
}

export type RateLimitBucket = { id: string; key: string; windowStart: Date; count: number; expiresAt: Date };

export function mapRateLimitBucket(r: TableRow): RateLimitBucket {
  return {
    id: r.$id,
    key: str(r.key),
    windowStart: dateReq(r.windowStart),
    count: num(r.count, 1),
    expiresAt: dateReq(r.expiresAt),
  };
}
