import { NextResponse, type NextRequest } from "next/server";
import { Query } from "node-appwrite";

import { findRow, listRows, T } from "@/lib/appwrite/tables";
import { isDbConfigured } from "@/lib/appwrite/client";
import { mapCoupon, mapVariant } from "@/lib/appwrite/models";
import { cartEstimateSchema } from "@/lib/validation/checkout";
import { shippingFeePaise, cartWeightKg } from "@/lib/pricing/shipping";
import { computeTotals } from "@/lib/pricing/totals";
import { validateCoupon } from "@/lib/pricing/coupons";
import { getStoreSettings } from "@/lib/settings";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";

/**
 * POST /api/cart/estimate — server-computed totals for the cart page
 * (shipping by pincode, coupon preview). The client never calculates money;
 * it only displays what this returns (spec Section I cart + Section K.1).
 */
export async function POST(request: NextRequest) {
  // Setup mode: clear 503 instead of a backend crash when no database is
  // connected (fresh deploy before env vars are set).
  if (!isDbConfigured()) {
    return NextResponse.json(
      { error: "Cart totals are unavailable — the store database is not connected." },
      { status: 503 },
    );
  }

  if (!(await rateLimit("checkout", clientIpFromHeaders(request.headers)))) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = cartEstimateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input." }, { status: 400 });
  }
  const { lines, couponCode } = parsed.data; // pincode validated by the schema

  // Fresh prices from the DB — the browser-sent cart is never trusted.
  const skus = [...new Set(lines.map((l) => l.sku))];
  const [variantRows, productRows] = await Promise.all([
    listRows(T.productVariants, [Query.equal("sku", skus), Query.equal("isActive", true)]),
    listRows(T.products, [Query.equal("isActive", true), Query.isNull("archivedAt")]),
  ]);
  const activeProductIds = new Set(productRows.map((p) => p.$id));
  const weightByProduct = new Map(productRows.map((p) => [p.$id, (p.weightGrams as number) ?? 0]));
  const variants = variantRows.map(mapVariant).filter((v) => activeProductIds.has(v.productId));
  const bySku = new Map(variants.map((v) => [v.sku, v]));

  const priceLines: { unitPricePaise: number; quantity: number }[] = [];
  const weightLines: { weightGrams: number; quantity: number }[] = [];
  let unavailable = false;
  let stockIssue: string | null = null;

  for (const line of lines) {
    const variant = bySku.get(line.sku);
    if (!variant) {
      unavailable = true;
      continue;
    }
    if (variant.stock < line.quantity) {
      stockIssue = `Only ${variant.stock} left of one item in your bag.`;
    }
    priceLines.push({ unitPricePaise: variant.pricePaise, quantity: line.quantity });
    weightLines.push({ weightGrams: weightByProduct.get(variant.productId) ?? 0, quantity: line.quantity });
  }

  if (priceLines.length === 0) {
    return NextResponse.json({ error: "Your bag items are no longer available." }, { status: 409 });
  }

  const settings = await getStoreSettings();
  const subtotalPaise = priceLines.reduce((sum, l) => sum + l.unitPricePaise * l.quantity, 0);

  let discountPaise = 0;
  let couponError: string | null = null;
  if (couponCode) {
    const couponRow = await findRow(T.coupons, [Query.equal("code", couponCode.toUpperCase())]);
    if (!couponRow) {
      couponError = "That coupon code doesn’t exist.";
    } else {
      const validation = validateCoupon(mapCoupon(couponRow), subtotalPaise);
      if (validation.ok) {
        discountPaise = validation.discountPaise;
      } else {
        couponError = validation.error;
      }
    }
  }

  const weightKg = cartWeightKg(weightLines);
  const shippingPaise = shippingFeePaise(subtotalPaise, weightKg, settings.shipping);
  const totals = computeTotals(priceLines, { discountPaise, shippingPaise });

  return NextResponse.json({
    subtotalPaise: totals.subtotalPaise,
    discountPaise: totals.discountPaise,
    shippingPaise: totals.shippingPaise,
    totalPaise: totals.totalPaise,
    freeThresholdPaise: settings.shipping.freeThresholdPaise,
    codAvailable: settings.cod.enabled && totals.totalPaise <= settings.cod.maxOrderPaise,
    couponApplied: discountPaise > 0,
    couponError,
    stockIssue,
    unavailable,
  });
}
