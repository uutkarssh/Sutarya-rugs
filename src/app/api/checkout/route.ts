import { NextResponse, type NextRequest } from "next/server";
import { Operator, Query } from "node-appwrite";

import {
  createRow,
  findRow,
  getRow,
  isConflict,
  isUniqueViolation,
  listRows,
  runTransaction,
  updateRow,
  T,
} from "@/lib/appwrite/tables";
import { isDbConfigured } from "@/lib/appwrite/client";
import { mapCoupon, mapVariant, jsonText } from "@/lib/appwrite/models";
import { getSessionUser } from "@/lib/auth/session";
import { normalizeIndianMobile, isValidIndianPincode } from "@/lib/validation/auth";
import { formatPaise } from "@/lib/money";
import { checkoutSchema } from "@/lib/validation/checkout";
import { computeTotals, isCodEligible } from "@/lib/pricing/totals";
import { computeCodAdvance } from "@/lib/pricing/cod";
import { shippingFeePaise, cartWeightKg } from "@/lib/pricing/shipping";
import { validateCoupon } from "@/lib/pricing/coupons";
import { getStoreSettings } from "@/lib/settings";
import { formatOrderNumber, nextSequence } from "@/lib/orders";
import { reservationExpiry, stockChangeOutcome } from "@/lib/orders-status";
import { createFamPaymentSession } from "@/lib/famgateway";
import { isFamGatewayConfigured } from "@/lib/env";
import { DEFAULT_SITE_URL } from "@/lib/constants";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";

/**
 * POST /api/checkout — the ONLY way an order is created.
 *
 * Security model (spec Section K), Appwrite port:
 *   1. Prices, shipping, discounts are recomputed server-side from the DB.
 *      The client sends only SKUs + quantities.
 *   2. Stock is decremented in a dedicated Appwrite transaction using the
 *      atomic Operator.decrement(qty, min=0): Appwrite applies the decrement
 *      only when the result stays >= 0, and the transaction's optimistic
 *      concurrency guarantees a row changed after staging makes the commit
 *      fail with 409 — so two buyers of the last unit can never both
 *      succeed (no overselling; verified by tests/unit/checkout-appwrite.test.ts).
 *   3. Coupons validated server-side; usage incremented atomically in the
 *      order transaction (a concurrent redemption 409s the commit).
 *   4. COD eligibility checked against admin settings.
 *   5. Order numbers are MAX+1 (not COUNT+1) with retry on races.
 *   6. FamGateway UPI sessions are created server-side with OUR computed
 *      amount; nothing is marked paid until the gateway confirms payment
 *      server-to-server (webhook / verify — the client never sends amounts).
 *
 * Phase A: validate + load variants + compute totals (pre-checks).
 * Phase B: TX1 — atomic stock decrement + deterministic verification
 *          (on any failure the decrements that applied are compensated).
 * Phase C: TX2 — order + items + event + payment + coupon usage, retried
 *          on order-number races (compensates stock on terminal failure).
 */

const MAX_ORDER_NUMBER_RETRIES = 5;

export async function POST(request: NextRequest) {
  // Setup mode: clear 503 instead of an Appwrite crash when no backend is
  // connected (fresh deploy before env vars are set).
  if (!isDbConfigured()) {
    return NextResponse.json(
      { error: "Checkout is unavailable — the store database is not connected." },
      { status: 503 },
    );
  }

  // Rate limit per IP (spec Section L).
  if (!(await rateLimit("checkout", clientIpFromHeaders(request.headers)))) {
    return NextResponse.json({ error: "Too many checkout attempts. Please wait a minute and try again." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Please check the form.", field: parsed.error.issues[0]?.path.join(".") },
      { status: 400 },
    );
  }
  const input = parsed.data;
  const phone = normalizeIndianMobile(input.phone)!; // schema guarantees validity
  const pincode = input.address.pincode;
  if (!isValidIndianPincode(pincode)) {
    return NextResponse.json({ error: "Enter a valid 6-digit pincode." }, { status: 400 });
  }

  // ---- Phase A: load variants fresh from the DB (never trust client prices) ----
  const skus = [...new Set(input.lines.map((l) => l.sku))];
  const variantRows = await listRows(T.productVariants, [Query.equal("sku", skus), Query.equal("isActive", true)]);
  const variantIds = variantRows.map((v) => v.$id);
  const productRows = variantIds.length
    ? await listRows(T.products, [Query.equal("isActive", true), Query.isNull("archivedAt")])
    : [];
  const activeProductIds = new Set(productRows.map((p) => p.$id));
  const imageRows = variantIds.length ? await listRows(T.productImages, [Query.orderAsc("sortOrder")]) : [];

  const bySku = new Map<string, { id: string; row: ReturnType<typeof mapVariant>; productName: string; weightGrams: number; imageUrl: string | null }>();
  const productNameById = new Map(productRows.map((p) => [p.$id, p.name as string]));
  const productWeightById = new Map(productRows.map((p) => [p.$id, (p.weightGrams as number) ?? 0]));
  const primaryImageByProduct = new Map<string, string>();
  for (const img of imageRows) {
    const pid = img.productId as string;
    if (!primaryImageByProduct.has(pid)) primaryImageByProduct.set(pid, img.url as string);
  }

  for (const raw of variantRows) {
    const variant = mapVariant(raw);
    if (!activeProductIds.has(variant.productId)) continue;
    bySku.set(variant.sku, {
      id: variant.id,
      row: variant,
      productName: productNameById.get(variant.productId) ?? variant.sku,
      weightGrams: productWeightById.get(variant.productId) ?? 0,
      imageUrl: primaryImageByProduct.get(variant.productId) ?? null,
    });
  }

  const orderLines: {
    variantId: string;
    sku: string;
    productName: string;
    variantLabel: string;
    imageUrl: string | null;
    unitPricePaise: number;
    quantity: number;
    weightGrams: number;
  }[] = [];

  for (const line of input.lines) {
    const variant = bySku.get(line.sku);
    if (!variant) {
      return NextResponse.json({ error: `An item in your bag (${line.sku}) is no longer available.` }, { status: 409 });
    }
    if (variant.row.stock < line.quantity) {
      return NextResponse.json(
        { error: `Only ${variant.row.stock} left of ${variant.productName} (${variant.row.label}).` },
        { status: 409 },
      );
    }
    if (orderLines.some((l) => l.variantId === variant.id)) {
      return NextResponse.json({ error: "Duplicate item in bag." }, { status: 400 });
    }
    orderLines.push({
      variantId: variant.id,
      sku: variant.row.sku,
      productName: variant.productName,
      variantLabel: variant.row.label,
      imageUrl: variant.imageUrl,
      unitPricePaise: variant.row.pricePaise,
      quantity: line.quantity,
      weightGrams: variant.weightGrams,
    });
  }

  // ---- Server-side totals ----
  const settings = await getStoreSettings();
  const subtotalPaise = orderLines.reduce((sum, l) => sum + l.unitPricePaise * l.quantity, 0);

  // Coupon (optional)
  let discountPaise = 0;
  let appliedCoupon: string | null = null;
  if (input.couponCode) {
    const couponRow = await findRow(T.coupons, [Query.equal("code", input.couponCode.toUpperCase())]);
    if (!couponRow) {
      return NextResponse.json({ error: "That coupon code doesn’t exist." }, { status: 400 });
    }
    const coupon = mapCoupon(couponRow);
    const validation = validateCoupon(coupon, subtotalPaise);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    discountPaise = validation.discountPaise;
    appliedCoupon = coupon.code;
  }

  // Shipping by weight band (free above threshold)
  const weightKg = cartWeightKg(orderLines.map((l) => ({ weightGrams: l.weightGrams, quantity: l.quantity })));
  const shippingPaise = shippingFeePaise(subtotalPaise, weightKg, settings.shipping);

  const totals = computeTotals(orderLines, { discountPaise, shippingPaise });

  // COD rules (spec Section K.5 + Fix request 2 §3): COD requires an online
  // ADVANCE payment, so the gateway must be configured; eligibility covers
  // the flag, the order limit and pincode serviceability.
  if (input.paymentMethod === "COD") {
    const allowed = settings.cod.serviceablePincodes.length === 0 || settings.cod.serviceablePincodes.includes(pincode);
    const cod = isCodEligible({
      codEnabled: settings.cod.enabled && isFamGatewayConfigured(),
      codMaxOrderPaise: settings.cod.maxOrderPaise,
      totalPaise: totals.totalPaise,
      pincodeServiceable: allowed,
    });
    if (!cod.eligible) {
      return NextResponse.json(
        { error: isFamGatewayConfigured() ? cod.reason : `${cod.reason} Online payment is required for the COD advance.` },
        { status: 400 },
      );
    }
  }

  // Amount charged ONLINE at checkout: the full total for UPI, the computed
  // advance for COD (Fix request 2 §3 — server-side, paise, rounded UP).
  const codSplit = input.paymentMethod === "COD" ? computeCodAdvance(totals.totalPaise, settings.cod.advancePercent) : null;
  const payableNowPaise = codSplit ? codSplit.advancePaise : totals.totalPaise;

  // Payment session (UPI: full total / COD: advance only). Created FIRST; if
  // it fails the customer has lost nothing (no local order row yet). The
  // return URL is keyed by the local payment row id (pre-generated,
  // deterministic) because the FamGateway order id only exists after this
  // call.
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? DEFAULT_SITE_URL).replace(/\/$/, "");
  let famSession: { famOrderId: string; paymentUrl: string; paymentRowId: string } | null = null;
  if (!isFamGatewayConfigured()) {
    return NextResponse.json(
      { error: "Online payment is not available on this store right now. Please try again later or contact us." },
      { status: 400 },
    );
  }
  try {
    const paymentRowId = crypto.randomUUID().replace(/-/g, "");
    const session = await createFamPaymentSession({
      amountPaise: payableNowPaise,
      customerName: input.address.name,
      customerEmail: input.email,
      customerPhone: phone,
      returnUrl: `${siteUrl}/api/checkout/return?p=${paymentRowId}`,
      webhookUrl: `${siteUrl}/api/webhooks/famgateway`,
    });
    famSession = { famOrderId: session.famOrderId, paymentUrl: session.checkoutUrl, paymentRowId };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Online payment is unavailable right now.";
    return NextResponse.json({ error: message }, { status: 502 });
  }

  const sessionUser = await getSessionUser();

  const shippingAddress = {
    name: input.address.name,
    phone,
    line1: input.address.line1,
    line2: input.address.line2 || null,
    city: input.address.city,
    state: input.address.state,
    pincode,
    country: input.address.country ?? "India",
  };

  // ---- Phase B: TX1 — atomic stock decrement with deterministic verification ----
  // Sequence: stage decrements → read base values (still pre-commit) →
  // commit (409s if any row changed since staging) → read after values →
  // verify after === base - qty. A successful commit means the base reads
  // are exactly the values the decrements applied to, so the verification
  // is deterministic.
  const baseStocks = new Map<string, number>(); // variantId -> stock value staged against
  try {
    await runTransaction(async (tx) => {
      for (const line of orderLines) {
        await tx.update(T.productVariants, line.variantId, { stock: Operator.decrement(line.quantity, 0) });
      }
      // Read the staged base values BEFORE committing. If another writer
      // commits past this point, our commit below 409s and these values are
      // discarded — they are only trusted on a successful commit.
      for (const line of orderLines) {
        const row = await getRow(T.productVariants, line.variantId);
        baseStocks.set(line.variantId, (row?.stock as number) ?? 0);
      }
    });
  } catch (e) {
    if (isConflict(e)) {
      return NextResponse.json(
        { error: "Someone just bought one of these pieces — your bag was refreshed. Please review and try again." },
        { status: 409 },
      );
    }
    console.error("[checkout] stock decrement failed:", e instanceof Error ? e.message : "unknown");
    return NextResponse.json(
      { error: "We couldn’t place your order. Please try again — you have not been charged." },
      { status: 500 },
    );
  }

  // Verify every decrement actually applied (floor-guarded decrement is
  // silently skipped when stock would go below 0 — see PHASE-9 report).
  const afterRows = await Promise.all(orderLines.map((l) => getRow(T.productVariants, l.variantId)));
  const applied: string[] = [];
  let skipped: string | null = null;
  for (const [i, line] of orderLines.entries()) {
    const before = baseStocks.get(line.variantId) ?? 0;
    const after = (afterRows[i]?.stock as number) ?? 0;
    const outcome = stockChangeOutcome(before, after, line.quantity);
    if (outcome === "APPLIED") {
      applied.push(line.variantId); // our decrement applied
    } else {
      skipped = skipped ?? `${line.productName} (${line.variantLabel})`; // SKIPPED (raced) or ANOMALY
    }
  }
  if (skipped !== null) {
    // Compensate only the decrements that applied (deterministic — the map
    // above tells us exactly which lines changed the stock).
    await Promise.all(
      applied.map((variantId) =>
        updateRow(T.productVariants, variantId, {
          stock: Operator.increment(orderLines.find((l) => l.variantId === variantId)!.quantity),
        }).catch(() => {}),
      ),
    );
    return NextResponse.json(
      { error: `Sorry — ${skipped} just went out of stock. Your bag was not charged.` },
      { status: 409 },
    );
  }

  // ---- Phase C: TX2 — order + items + event + payment + coupon usage ----
  type CreatedOrder = { id: string; orderNumber: string; totalPaise: number; status: string };

  let created: CreatedOrder | null = null;
  let lastError: string | null = null;

  for (let attempt = 0; attempt < MAX_ORDER_NUMBER_RETRIES && !created; attempt++) {
    try {
      created = await runTransaction(async (tx) => {
        // Order number: MAX+1 among this year's numbers (never COUNT+1 —
        // deletions must not cause collisions).
        const yearPrefix = `SR-${new Date(Date.now() + 5.5 * 3600 * 1000).getUTCFullYear()}-`;
        const lastOrderRow = await findRow(T.orders, [
          Query.startsWith("orderNumber", yearPrefix),
          Query.orderDesc("orderNumber"),
          Query.limit(1),
        ]);
        const sequence = nextSequence(lastOrderRow ? [lastOrderRow.orderNumber as string] : []);
        const orderNumber = formatOrderNumber(sequence + attempt); // attempt bump avoids races

        // Coupon re-validated inside the transaction; the increment is part
        // of the staged set so a concurrent redemption 409s the commit.
        if (appliedCoupon) {
          const couponRow = await findRow(T.coupons, [Query.equal("code", appliedCoupon)]);
          if (!couponRow) throw new Error("COUPON_CONFLICT");
          const stillValid = validateCoupon(mapCoupon(couponRow), subtotalPaise);
          if (!stillValid.ok) throw new Error("COUPON_CONFLICT");
          await tx.update(T.coupons, couponRow.$id, { usedCount: Operator.increment(1) });
        }

        const orderId = crypto.randomUUID().replace(/-/g, "");
        await tx.create(T.orders, orderId, {
          orderNumber,
          profileId: sessionUser?.id ?? null,
          email: input.email.toLowerCase(),
          phone,
          shippingAddress: jsonText(shippingAddress),
          subtotalPaise: totals.subtotalPaise,
          shippingPaise: totals.shippingPaise,
          discountPaise: totals.discountPaise,
          totalPaise: totals.totalPaise,
          advancePaise: codSplit?.advancePaise ?? null,
          balanceDuePaise: codSplit?.balanceDuePaise ?? null,
          reservationExpiresAt: reservationExpiry().toISOString(),
          stockReleasedAt: null,
          paymentMethod: input.paymentMethod,
          paymentStatus: "PENDING",
          // BOTH methods start unpaid: the order becomes real (CONFIRMED) only
          // when the gateway verifies the payment (webhook/verify/return).
          status: "PENDING_PAYMENT",
          couponCode: appliedCoupon,
          trackingNumber: null,
          courierName: null,
          notes: input.notes || null,
        });
        await tx.createMany(
          T.orderItems,
          orderLines.map((l) => ({
            orderId,
            variantId: l.variantId,
            productName: l.productName,
            variantLabel: l.variantLabel,
            imageUrl: l.imageUrl,
            unitPricePaise: l.unitPricePaise,
            quantity: l.quantity,
          })),
        );
        await tx.create(T.orderEvents, crypto.randomUUID().replace(/-/g, ""), {
          orderId,
          status: "PENDING_PAYMENT",
          note:
            input.paymentMethod === "COD"
              ? `Order created — pay the advance ${formatPaise(payableNowPaise)} online, ${formatPaise(codSplit?.balanceDuePaise ?? 0)} on delivery`
              : "Order created, awaiting payment",
          createdByAdminId: null,
        });
        if (famSession) {
          await tx.create(T.payments, famSession.paymentRowId, {
            orderId,
            famOrderId: famSession.famOrderId,
            utr: null,
            senderName: null,
            amountPaise: payableNowPaise,
            status: "CREATED",
            rawPayload: null,
          });
        }

        return { id: orderId, orderNumber, totalPaise: totals.totalPaise, status: "PENDING_PAYMENT" };
      });
    } catch (e) {
      if (e instanceof Error && e.message === "COUPON_CONFLICT") {
        await compensateStock(orderLines);
        return NextResponse.json({ error: "This coupon was just fully redeemed. Please remove it and try again." }, { status: 409 });
      }
      if (isUniqueViolation(e) || isConflict(e)) {
        lastError = e instanceof Error ? e.message : "conflict";
        continue; // order-number race → retry with the next sequence
      }
      console.error("[checkout] order transaction failed:", e instanceof Error ? e.message : "unknown");
      lastError = e instanceof Error ? e.message : "unknown";
      continue;
    }
  }

  if (!created) {
    // Terminal failure: give the stock back (every decrement was verified
    // applied in Phase B, so compensation is deterministic).
    await compensateStock(orderLines);
    console.error("[checkout] order number generation exhausted:", lastError);
    return NextResponse.json({ error: "We couldn’t place your order. Please try again — you have not been charged." }, { status: 500 });
  }

  // First checkout address → the customer's default address book entry
  // (Fix request 2 §4). Only what the user submitted, only when they have
  // no addresses yet.
  if (sessionUser) {
    try {
      const existing = await listRows(T.addresses, [Query.equal("profileId", sessionUser.id), Query.limit(1)]);
      if (existing.length === 0) {
        await createRow(T.addresses, crypto.randomUUID().replace(/-/g, ""), {
          profileId: sessionUser.id,
          ...shippingAddress,
          isDefault: true,
        });
      }
    } catch (e) {
      // Address book is a convenience — never fail checkout over it.
      console.error("[checkout] address book save failed:", e instanceof Error ? e.message : "unknown");
    }
  }

  // NOTE (Fix request 2 §2): NO notifications fire here. Emails and owner
  // alerts are sent only after the payment is VERIFIED (lib/payments.ts).

  // Let the buyer see their confirmation page (httpOnly cookie, 1 day).
  const response = NextResponse.json({
    ok: true,
    orderNumber: created.orderNumber,
    totalPaise: created.totalPaise,
    paymentMethod: input.paymentMethod,
    paymentUrl: famSession?.paymentUrl ?? null,
    payableNowPaise,
    balanceDuePaise: codSplit?.balanceDuePaise ?? 0,
  });
  const cookie = request.cookies.get("recent_orders")?.value;
  const recent = cookie ? cookie.split(",").filter(Boolean).slice(-4) : [];
  recent.push(created.orderNumber);
  response.cookies.set("recent_orders", recent.join(","), {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24,
    path: "/",
  });
  return response;
}

async function compensateStock(orderLines: { variantId: string; quantity: number }[]): Promise<void> {
  await Promise.all(
    orderLines.map((l) =>
      updateRow(T.productVariants, l.variantId, { stock: Operator.increment(l.quantity) }).catch((e) => {
        console.error("[checkout] stock compensation failed:", e instanceof Error ? e.message : "unknown");
      }),
    ),
  );
}
