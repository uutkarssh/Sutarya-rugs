import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { requireFamGatewayApiKey } from "@/lib/env";

/**
 * FamGateway integration via REST (https://famgateway.in — docs.txt v2.0,
 * openapi.json v2.0.0). No SDK — keeps the serverless bundle small.
 *
 * Flow (non-custodial UPI):
 *   1. POST /api/create-order (X-Api-Key) → order_id + hosted checkout_url
 *      + QR + UPI intent. Sessions expire after a short window.
 *   2. The customer pays by UPI; FamGateway verifies the bank credit and
 *      POSTs an HMAC-SHA256 signed webhook to our /api/webhooks/famgateway.
 *   3. Authoritative check: GET /api/verify-order.php (API key) returns
 *      success/pending/expired + the NPCI UTR — nothing is marked PAID
 *      until THIS endpoint (or the signature-verified webhook) says so.
 *
 * Webhook signature: HMAC_SHA256(raw_request_body, FAMGATEWAY_API_KEY) hex
 * in the X-FamGateway-Signature header (the API key IS the signing secret).
 */

const FAMGATEWAY_BASE_URL = "https://famgateway.in";
const REQUEST_TIMEOUT_MS = 12_000;

export type FamPaymentSession = {
  famOrderId: string;
  checkoutUrl: string;
  qrUrl: string;
  upiIntent: string;
  upiId: string;
  payableAmount: string;
  expiresAtIst: string;
};

type CreateOrderResponse = {
  status?: string;
  message?: string;
  error?: string;
  data?: {
    order_id?: string;
    qr_url?: string;
    checkout_url?: string;
    upi_intent?: string;
    upi_id?: string;
    payable_amount?: string;
    expires_at_ist?: string;
  };
};

/**
 * True for a public https URL (gateway SSRF-firewall-safe). Localhost and
 * private hosts are excluded — FamGateway refuses them as webhook targets,
 * and in local dev we simply rely on the return/verify paths instead.
 */
function isPublicHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "[::1]") return false;
    if (host.endsWith(".local") || host.endsWith(".internal")) return false;
    // Private/reserved IPv4 ranges (10.x, 172.16-31.x, 192.168.x).
    if (/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Creates a FamGateway UPI payment session. `amountPaise` is integer paise
 * (the store's single source of truth for money); FamGateway takes rupees.
 * The reserved payable amount must match the request exactly — verified on
 * return and asserted here — so the customer can never be asked for a
 * different amount than our server computed.
 */
export async function createFamPaymentSession(params: {
  amountPaise: number;
  customerName?: string | null;
  customerEmail?: string | null;
  customerPhone?: string | null;
  returnUrl: string;
  webhookUrl: string;
}): Promise<FamPaymentSession> {
  if (!Number.isInteger(params.amountPaise) || params.amountPaise < 100) {
    throw new Error("FamGateway order amount must be integer paise of at least ₹1.");
  }
  const apiKey = requireFamGatewayApiKey();

  const response = await fetch(`${FAMGATEWAY_BASE_URL}/api/create-order`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": apiKey },
    body: JSON.stringify({
      amount: params.amountPaise / 100,
      ...(params.customerName ? { customer_name: params.customerName } : {}),
      ...(params.customerEmail ? { customer_email: params.customerEmail } : {}),
      ...(params.customerPhone ? { customer_phone: params.customerPhone } : {}),
      redirect_url: params.returnUrl,
      // The gateway SSRF-blocks private/loopback webhook targets (local dev);
      // only forward public https URLs.
      ...(isPublicHttpsUrl(params.webhookUrl) ? { webhook_url: params.webhookUrl } : {}),
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const body = (await response.json().catch(() => ({}))) as CreateOrderResponse;
  if (!response.ok || body.status !== "success" || !body.data?.order_id || !body.data.checkout_url) {
    // Never log the API key; only the status and gateway message.
    const detail = body.message ?? body.error ?? `HTTP ${response.status}`;
    throw new Error(`FamGateway order creation failed (${detail}).`);
  }

  const session: FamPaymentSession = {
    famOrderId: body.data.order_id,
    checkoutUrl: body.data.checkout_url,
    qrUrl: body.data.qr_url ?? `${FAMGATEWAY_BASE_URL}/api/qr-image.php?order_id=${body.data.order_id}`,
    upiIntent: body.data.upi_intent ?? "",
    upiId: body.data.upi_id ?? "",
    payableAmount: body.data.payable_amount ?? String(params.amountPaise / 100),
    expiresAtIst: body.data.expires_at_ist ?? "",
  };

  // The payable amount must equal what we asked for (gateway guarantee:
  // "Strictly matches requested base amount"). Defend anyway.
  if (!amountMatchesPaise(session.payableAmount, params.amountPaise)) {
    throw new Error("FamGateway returned a mismatched payable amount; session rejected.");
  }
  return session;
}

export type FamPaymentVerification = {
  status: "success" | "pending" | "expired";
  famOrderId: string;
  amount: string | null;
  utr: string | null;
  senderName: string | null;
  paidAt: string | null;
};

type VerifyOrderResponse = {
  status?: string;
  message?: string;
  error?: string;
  order_id?: string;
  amount?: string | number;
  utr?: string | null;
  sender_name?: string | null;
  paid_at?: string | null;
};

/**
 * Authoritative server-to-server payment check (GET /api/verify-order.php).
 * Returns the lifecycle status plus the NPCI UTR once paid.
 */
export async function verifyFamPayment(famOrderId: string): Promise<FamPaymentVerification> {
  const apiKey = requireFamGatewayApiKey();

  const url = new URL(`${FAMGATEWAY_BASE_URL}/api/verify-order.php`);
  url.searchParams.set("order_id", famOrderId);
  const response = await fetch(url, {
    headers: { "X-Api-Key": apiKey },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });

  const body = (await response.json().catch(() => ({}))) as VerifyOrderResponse;
  if (!response.ok) {
    const detail = body.message ?? body.error ?? `HTTP ${response.status}`;
    throw new Error(`FamGateway verification failed (${detail}).`);
  }

  const status =
    body.status === "success" || body.status === "pending" || body.status === "expired" ? body.status : "pending";
  return {
    status,
    famOrderId: body.order_id ?? famOrderId,
    amount: body.amount != null ? String(body.amount) : null,
    utr: body.utr ?? null,
    senderName: body.sender_name ?? null,
    paidAt: body.paid_at ?? null,
  };
}

/**
 * True when the gateway-reported rupee amount matches the expected paise
 * amount exactly (e.g. "499.00" === 49900). Float-safe via round-trip.
 */
export function amountMatchesPaise(gatewayAmount: string | number | null, expectedPaise: number): boolean {
  if (gatewayAmount == null) return false;
  const rupees = typeof gatewayAmount === "number" ? gatewayAmount : Number.parseFloat(gatewayAmount);
  if (!Number.isFinite(rupees)) return false;
  return Math.round(rupees * 100) === expectedPaise;
}

function hmacEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Verifies the webhook signature over the RAW request body. The HMAC secret
 * is the merchant API key itself (FamGateway docs Section 6).
 */
export function verifyFamWebhookSignature(rawBody: string, signature: string): boolean {
  const secret = requireFamGatewayApiKey();
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  return hmacEqual(expected, signature);
}

/** Test seam: computes a valid webhook signature (used by unit tests only). */
export function computeWebhookSignatureForTest(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
}
