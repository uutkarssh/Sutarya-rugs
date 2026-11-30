import { NextResponse, type NextRequest } from "next/server";

import { confirmFamPayment } from "@/lib/payments";
import { verifyPaymentSchema } from "@/lib/validation/checkout";

/**
 * POST /api/checkout/verify — the storefront's UPI status panel calls this
 * after FamGateway's PUBLIC checkout-status endpoint reports a success.
 *
 * The client only sends IDENTIFIERS (order number + FamGateway order id) —
 * the authoritative check is a server-to-server verify-order call with our
 * API key, and the settled amount must equal our server-computed total
 * before anything is marked paid (spec Section K.2). Idempotent (K.4).
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = verifyPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid verification payload." }, { status: 400 });
  }
  const { orderNumber } = parsed.data;

  let outcome;
  try {
    outcome = await confirmFamPayment({ famOrderId: parsed.data.famOrderId, source: "verify" });
  } catch {
    return NextResponse.json({ error: "Online payments are not configured on this deployment." }, { status: 503 });
  }

  if (outcome.ok) {
    return NextResponse.json({
      ok: true,
      orderNumber,
      alreadyVerified: outcome.alreadyPaid,
    });
  }

  const status = outcome.status;
  if (status === "pending" || status === "expired") {
    // Expected states while the customer is still paying — not errors.
    return NextResponse.json({ ok: false, status, message: outcome.message }, { status: 200 });
  }
  if (status === "gateway_error") {
    return NextResponse.json({ error: outcome.message }, { status: 502 });
  }
  return NextResponse.json({ error: outcome.message }, { status: 400 });
}
