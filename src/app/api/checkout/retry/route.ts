import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { Query } from "node-appwrite";

import { findRow, runTransaction, T } from "@/lib/appwrite/tables";
import { mapOrder } from "@/lib/appwrite/models";
import { createFamPaymentSession } from "@/lib/famgateway";
import { expireOpenPayments } from "@/lib/payments";
import { isFamGatewayConfigured } from "@/lib/env";
import { getSessionUser } from "@/lib/auth/session";
import { DEFAULT_SITE_URL } from "@/lib/constants";
import { retryPaymentSchema } from "@/lib/validation/checkout";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";
import { releaseOrderStock, reserveStockForRetry } from "@/lib/orders-reservations";

/**
 * POST /api/checkout/retry — creates a FRESH FamGateway session for an
 * existing unpaid order (UPI full payment or COD advance) and redirects the
 * customer to the hosted checkout again.
 *
 * Stock handling (Fix request 2 §2): if the 15-minute reservation expired
 * and was released, the stock is re-reserved first (availability re-checked,
 * never overselling). If the reservation is still held, the window extends.
 *
 * Access control mirrors the order page (spec Section K.7): the
 * recent-orders httpOnly cookie (this browser placed the order) or
 * ownership by the signed-in account. Nothing else can mint a payment link.
 */
export async function POST(request: NextRequest) {
  if (!(await rateLimit("checkout", clientIpFromHeaders(request.headers)))) {
    return NextResponse.json({ error: "Too many attempts. Please wait a minute and try again." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const parsed = retryPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid order number." }, { status: 400 });
  }
  const { orderNumber } = parsed.data;

  const orderRow = await findRow(T.orders, [Query.equal("orderNumber", orderNumber)]);
  if (!orderRow) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  const order = mapOrder(orderRow);

  // Ownership: cookie or signed-in profile.
  const cookieStore = await cookies();
  const recent = (cookieStore.get("recent_orders")?.value ?? "").split(",").filter(Boolean);
  const user = await getSessionUser();
  if (!recent.includes(orderNumber) && !(user !== null && order.profileId === user.id)) {
    return NextResponse.json({ error: "Please verify this order first (track it with your email)." }, { status: 403 });
  }

  // Only unpaid orders in the pre-payment state can be retried (UPI full
  // payment or COD advance alike — Fix request 2 §2/§3).
  if (order.paymentStatus === "PAID" || order.paymentStatus === "PARTIALLY_PAID" || order.status !== "PENDING_PAYMENT") {
    return NextResponse.json({ error: "This order does not need a payment retry." }, { status: 409 });
  }
  if (!isFamGatewayConfigured()) {
    return NextResponse.json({ error: "Online payment is not available right now." }, { status: 503 });
  }

  // Lazy expiry: if this order's reservation window has passed, release the
  // stock now (so the numbers are honest)…
  await releaseOrderStock(order);

  // …then re-reserve for the retry (fails cleanly if the pieces sold out).
  const freshRow = await findRow(T.orders, [Query.equal("orderNumber", orderNumber)]);
  const fresh = freshRow ? mapOrder(freshRow) : order;
  const reserve = await reserveStockForRetry(fresh);
  if (!reserve.ok) {
    return NextResponse.json({ error: reserve.error }, { status: 409 });
  }

  // Amount: the COD advance, or the full total for UPI.
  const payableNowPaise = order.paymentMethod === "COD" ? (order.advancePaise ?? order.totalPaise) : order.totalPaise;

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? DEFAULT_SITE_URL).replace(/\/$/, "");
  const paymentRowId = crypto.randomUUID().replace(/-/g, "");
  let session;
  try {
    session = await createFamPaymentSession({
      amountPaise: payableNowPaise,
      customerName: order.shippingAddress.name,
      customerEmail: order.email,
      customerPhone: order.phone,
      returnUrl: `${siteUrl}/api/checkout/return?p=${paymentRowId}`,
      webhookUrl: `${siteUrl}/api/webhooks/famgateway`,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not create a payment session.";
    return NextResponse.json({ error: message }, { status: 502 });
  }

  // Old open sessions expire; the new session becomes the live one.
  await expireOpenPayments(order.id);
  await runTransaction(async (tx) => {
    await tx.create(T.payments, paymentRowId, {
      orderId: order.id,
      famOrderId: session.famOrderId,
      utr: null,
      senderName: null,
      amountPaise: payableNowPaise,
      status: "CREATED",
      rawPayload: null,
    });
  });

  return NextResponse.json({ ok: true, orderNumber, paymentUrl: session.checkoutUrl });
}
