import { NextResponse, type NextRequest } from "next/server";

import { getRow, T } from "@/lib/appwrite/tables";
import { mapPayment } from "@/lib/appwrite/models";
import { confirmFamPayment } from "@/lib/payments";

/**
 * GET /api/checkout/return?p=<paymentRowId> — the FamGateway hosted checkout
 * redirects the customer here after payment. Always answers with a redirect
 * (never HTML): it first performs the authoritative server-to-server
 * verification (idempotent — the webhook usually already confirmed), then
 * sends the buyer to their order page.
 *
 * Marking an order paid here is safe: the decision comes from FamGateway's
 * verify-order endpoint + an exact amount match, never from this URL being
 * visited (spec Section K.2).
 */
export async function GET(request: NextRequest) {
  const paymentRowId = request.nextUrl.searchParams.get("p") ?? "";

  // Validate shape early: our payment row ids are 32 hex chars.
  if (!/^[a-f0-9]{32}$/.test(paymentRowId)) {
    return NextResponse.redirect(new URL("/track-order", request.nextUrl.origin));
  }

  let paymentRow;
  try {
    paymentRow = await getRow(T.payments, paymentRowId);
  } catch {
    paymentRow = null;
  }
  if (!paymentRow) {
    return NextResponse.redirect(new URL("/track-order", request.nextUrl.origin));
  }
  const payment = mapPayment(paymentRow);
  if (!payment.famOrderId) {
    return NextResponse.redirect(new URL("/track-order", request.nextUrl.origin));
  }

  try {
    const outcome = await confirmFamPayment({ famOrderId: payment.famOrderId, source: "return" });
    if (outcome.ok) {
      return NextResponse.redirect(
        new URL(`/order/${outcome.orderNumber}?payment=return`, request.nextUrl.origin),
      );
    }
    if (outcome.status === "not_found") {
      return NextResponse.redirect(new URL("/track-order", request.nextUrl.origin));
    }
    // pending / expired / mismatch — the order page's payment panel takes
    // over (polling + retry). Not an error for the customer.
    console.warn(`[return] payment ${payment.famOrderId} not confirmed: ${outcome.status}`);
  } catch (e) {
    console.error("[return] confirmation error:", e instanceof Error ? e.message : "unknown");
  }

  // Find the order number for a friendlier landing than /track-order.
  try {
    const orderRow = await getRow(T.orders, payment.orderId);
    const orderNumber = orderRow?.orderNumber;
    if (typeof orderNumber === "string" && /^SR-\d{4}-\d{6}$/.test(orderNumber)) {
      return NextResponse.redirect(new URL(`/order/${orderNumber}?payment=return`, request.nextUrl.origin));
    }
  } catch {
    /* fall through */
  }
  return NextResponse.redirect(new URL("/track-order", request.nextUrl.origin));
}
