import { NextResponse, type NextRequest } from "next/server";

import { db, isDbConfigured } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { normalizeIndianMobile, isValidIndianPincode } from "@/lib/validation/auth";
import { checkoutSchema } from "@/lib/validation/checkout";
import { computeTotals, isCodEligible } from "@/lib/pricing/totals";
import { shippingFeePaise, cartWeightKg } from "@/lib/pricing/shipping";
import { validateCoupon } from "@/lib/pricing/coupons";
import { getStoreSettings } from "@/lib/settings";
import { formatOrderNumber, nextSequence } from "@/lib/orders";
import { createRazorpayOrder } from "@/lib/razorpay";
import { notifyAdminOfOrder, notifyOrder } from "@/lib/email";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";

/**
 * POST /api/checkout — the ONLY way an order is created.
 *
 * Security model (spec Section K):
 *   1. Prices, shipping, discounts are recomputed server-side from the DB.
 *      The client sends only SKUs + quantities.
 *   2. Order creation + stock decrement happen in ONE database transaction,
 *      with a conditional update (stock decremented only when sufficient —
 *      no overselling).
 *   3. Coupons validated server-side; usage incremented atomically.
 *   4. COD eligibility checked against admin settings.
 *   5. Order numbers are MAX+1 (not COUNT+1) with retry on races.
 *   6. Razorpay orders are created server-side; nothing is marked paid
 *      until the signature is verified (verify route / webhook).
 */

const MAX_ORDER_NUMBER_RETRIES = 5;

export async function POST(request: NextRequest) {
  // Setup mode: clear 503 instead of a Prisma crash when no database is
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

  // ---- Load variants fresh from the DB (never trust client prices) ----
  const skus = [...new Set(input.lines.map((l) => l.sku))];
  const variants = await db.productVariant.findMany({
    where: {
      sku: { in: skus },
      isActive: true,
      product: { isActive: true, archivedAt: null },
    },
    include: {
      product: {
        select: { name: true, weightGrams: true, images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } },
      },
    },
  });
  const bySku = new Map(variants.map((v) => [v.sku, v]));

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
    if (variant.stock < line.quantity) {
      return NextResponse.json(
        { error: `Only ${variant.stock} left of ${variant.product.name} (${variant.label}).` },
        { status: 409 },
      );
    }
    if (orderLines.some((l) => l.variantId === variant.id)) {
      return NextResponse.json({ error: "Duplicate item in bag." }, { status: 400 });
    }
    orderLines.push({
      variantId: variant.id,
      sku: variant.sku,
      productName: variant.product.name,
      variantLabel: variant.label,
      imageUrl: variant.product.images[0]?.url ?? null,
      unitPricePaise: variant.pricePaise,
      quantity: line.quantity,
      weightGrams: variant.product.weightGrams,
    });
  }

  // ---- Server-side totals ----
  const settings = await getStoreSettings();
  const subtotalPaise = orderLines.reduce((sum, l) => sum + l.unitPricePaise * l.quantity, 0);

  // Coupon (optional)
  let discountPaise = 0;
  let appliedCoupon: string | null = null;
  if (input.couponCode) {
    const coupon = await db.coupon.findUnique({ where: { code: input.couponCode.toUpperCase() } });
    if (!coupon) {
      return NextResponse.json({ error: "That coupon code doesn’t exist." }, { status: 400 });
    }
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

  // COD rules (spec Section K.5). At launch every valid Indian pincode is
  // COD-serviceable (manual fulfilment); the check is centralized here so a
  // serviceability list can be plugged in later.
  if (input.paymentMethod === "COD") {
    const cod = isCodEligible({
      codEnabled: settings.cod.enabled,
      codMaxOrderPaise: settings.cod.maxOrderPaise,
      totalPaise: totals.totalPaise,
      pincodeServiceable: true,
    });
    if (!cod.eligible) {
      return NextResponse.json({ error: cod.reason }, { status: 400 });
    }
  }

  // For online payments, create the Razorpay order FIRST; if that fails the
  // customer has lost nothing (no local order row yet).
  let razorpayOrder: { id: string; amount: number } | null = null;
  if (input.paymentMethod === "RAZORPAY") {
    try {
      const provisionalNumber = `draft-${Date.now().toString(36)}`;
      const rp = await createRazorpayOrder({ amountPaise: totals.totalPaise, receipt: provisionalNumber });
      razorpayOrder = { id: rp.id, amount: rp.amount };
    } catch (e) {
      const message = e instanceof Error ? e.message : "Online payment is unavailable right now.";
      return NextResponse.json({ error: `${message} You can still order with Cash on Delivery.` }, { status: 502 });
    }
  }

  // ---- Create the order in ONE transaction with atomic stock decrement ----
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

  type CreatedOrder = { id: string; orderNumber: string; totalPaise: number; status: string };

  let created: CreatedOrder | null = null;
  let lastError: string | null = null;

  for (let attempt = 0; attempt < MAX_ORDER_NUMBER_RETRIES && !created; attempt++) {
    try {
      created = await db.$transaction(
        async (tx) => {
          // Order number: MAX+1 among this year's numbers (never COUNT+1 —
          // deletions must not cause collisions).
          const yearPrefix = `SR-${new Date(Date.now() + 5.5 * 3600 * 1000).getUTCFullYear()}-`;
          const lastOrder = await tx.order.findFirst({
            where: { orderNumber: { startsWith: yearPrefix } },
            orderBy: { orderNumber: "desc" },
            select: { orderNumber: true },
          });
          const sequence = nextSequence(lastOrder ? [lastOrder.orderNumber] : []);
          const orderNumber = formatOrderNumber(sequence + attempt); // attempt bump avoids races

          // ATOMIC STOCK DECREMENT: only succeeds when every line has
          // sufficient stock. A concurrent buyer of the last unit makes
          // this fail and the whole transaction rolls back (no overselling).
          for (const line of orderLines) {
            const updated = await tx.productVariant.updateMany({
              where: { id: line.variantId, stock: { gte: line.quantity } },
              data: { stock: { decrement: line.quantity } },
            });
            if (updated.count !== 1) {
              throw new Error(`STOCK_CONFLICT:${line.productName} (${line.variantLabel})`);
            }
          }

          // Atomic coupon usage increment, re-validated inside the transaction.
          if (appliedCoupon) {
            const coupon = await tx.coupon.findUnique({ where: { code: appliedCoupon } });
            if (!coupon) throw new Error("COUPON_CONFLICT");
            const stillValid = validateCoupon(coupon, subtotalPaise);
            if (!stillValid.ok) throw new Error("COUPON_CONFLICT");
            await tx.coupon.update({
              where: { code: appliedCoupon },
              data: { usedCount: { increment: 1 } },
            });
          }

          const order = await tx.order.create({
            data: {
              orderNumber,
              profileId: sessionUser?.id ?? null,
              email: input.email,
              phone,
              shippingAddress,
              subtotalPaise: totals.subtotalPaise,
              shippingPaise: totals.shippingPaise,
              discountPaise: totals.discountPaise,
              totalPaise: totals.totalPaise,
              paymentMethod: input.paymentMethod,
              paymentStatus: "PENDING",
              status: input.paymentMethod === "COD" ? "CONFIRMED" : "PENDING_PAYMENT",
              couponCode: appliedCoupon,
              notes: input.notes || null,
              items: {
                create: orderLines.map((l) => ({
                  variantId: l.variantId,
                  productName: l.productName,
                  variantLabel: l.variantLabel,
                  imageUrl: l.imageUrl,
                  unitPricePaise: l.unitPricePaise,
                  quantity: l.quantity,
                })),
              },
              events: {
                create: {
                  status: input.paymentMethod === "COD" ? "CONFIRMED" : "PENDING_PAYMENT",
                  note: input.paymentMethod === "COD" ? "Order placed (Cash on Delivery)" : "Order created, awaiting payment",
                },
              },
              payments: razorpayOrder
                ? {
                    create: {
                      razorpayOrderId: razorpayOrder.id,
                      amountPaise: razorpayOrder.amount,
                      status: "CREATED",
                    },
                  }
                : undefined,
            },
            select: { id: true, orderNumber: true, totalPaise: true, status: true },
          });

          return order;
        },
        { timeout: 15000 },
      );
    } catch (e) {
      const message = e instanceof Error ? e.message : "unknown";
      if (message.startsWith("STOCK_CONFLICT:")) {
        return NextResponse.json(
          { error: `Sorry — ${message.slice("STOCK_CONFLICT:".length)} just went out of stock. Your bag was not charged.` },
          { status: 409 },
        );
      }
      if (message === "COUPON_CONFLICT") {
        return NextResponse.json({ error: "This coupon was just fully redeemed. Please remove it and try again." }, { status: 409 });
      }
      // Unique order-number race (P2002) → retry with the next sequence.
      if (message.includes("P2002") || message.includes("orderNumber")) {
        lastError = message;
        continue;
      }
      console.error("[checkout] transaction failed:", message);
      return NextResponse.json(
        { error: "We couldn’t place your order. Please try again — you have not been charged." },
        { status: 500 },
      );
    }
  }

  if (!created) {
    console.error("[checkout] order number generation exhausted:", lastError);
    return NextResponse.json({ error: "We couldn’t place your order. Please try again." }, { status: 500 });
  }

  // Notifications (single swap point, never blocks the response path).
  const notification = {
    orderNumber: created.orderNumber,
    email: input.email,
    totalPaise: created.totalPaise,
    itemCount: orderLines.reduce((sum, l) => sum + l.quantity, 0),
    paymentMethod: input.paymentMethod,
    status: created.status,
  };
  void notifyOrder(notification);
  if (process.env.ADMIN_EMAIL) {
    void notifyAdminOfOrder(notification, process.env.ADMIN_EMAIL);
  }

  // Let the buyer see their confirmation page (httpOnly cookie, 1 day).
  const response = NextResponse.json({
    ok: true,
    orderNumber: created.orderNumber,
    totalPaise: created.totalPaise,
    paymentMethod: input.paymentMethod,
    razorpay: razorpayOrder ? { orderId: razorpayOrder.id, amount: razorpayOrder.amount, currency: "INR" } : null,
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
