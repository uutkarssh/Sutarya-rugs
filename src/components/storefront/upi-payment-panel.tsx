"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2, RefreshCw, Smartphone } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPaise } from "@/lib/money";

/**
 * Live UPI payment status for a pending order (FamGateway).
 *
 * Polls FamGateway's PUBLIC checkout-status endpoint (order id only — no
 * API key, docs Section 3) every 4 seconds; the moment it reports success
 * our own server performs the AUTHORITATIVE verification
 * (POST /api/checkout/verify → server-to-server + amount match) and the
 * page refreshes into the confirmed state. Expired sessions offer a retry
 * that mints a fresh session (server-validated ownership).
 */
const POLL_INTERVAL_MS = 4000;

export function UpiPaymentPanel({
  orderNumber,
  famOrderId,
  hostedCheckoutUrl,
  amountPaise,
  isAdvance = false,
  stockReleased = false,
}: {
  orderNumber: string;
  famOrderId: string;
  hostedCheckoutUrl: string;
  amountPaise?: number;
  isAdvance?: boolean;
  stockReleased?: boolean;
}) {
  const router = useRouter();
  const [state, setState] = React.useState<"pending" | "verifying" | "expired" | "retrying">("pending");

  // Poll the public status endpoint; drive UI only.
  React.useEffect(() => {
    if (state !== "pending") return;
    let cancelled = false;

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`https://famgateway.in/api/checkout-status.php?order_id=${encodeURIComponent(famOrderId)}`, {
          cache: "no-store",
        });
        const data: { status?: string } = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (data.status === "success") {
          setState("verifying");
          const verifyRes = await fetch("/api/checkout/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orderNumber, famOrderId }),
          });
          const verify: { ok?: boolean; status?: string; error?: string } = await verifyRes.json().catch(() => ({}));
          if (verifyRes.ok && verify.ok) {
            toast.success("Payment received — order confirmed!");
            router.refresh();
            return;
          }
          if (verify.status === "expired" || verify.status === "pending") {
            // The public endpoint said success but our authoritative check
            // disagrees — keep polling briefly; the webhook may land first.
            setState("pending");
            return;
          }
          toast.error(verify.error ?? "Verification is pending — this page updates automatically.");
          setState("pending");
        } else if (data.status === "expired") {
          setState("expired");
        }
      } catch {
        /* transient network error — keep polling */
      }
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [state, famOrderId, orderNumber, router]);

  async function retryPayment() {
    setState("retrying");
    try {
      const res = await fetch("/api/checkout/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber }),
      });
      const json: { ok?: boolean; paymentUrl?: string; error?: string } = await res.json().catch(() => ({}));
      if (res.ok && json.ok && json.paymentUrl) {
        window.location.href = json.paymentUrl;
        return;
      }
      toast.error(json.error ?? "Could not create a new payment link. Please try again.");
      setState("expired");
    } catch {
      toast.error("Could not create a new payment link. Please try again.");
      setState("expired");
    }
  }

  return (
    <Card className="border-terracotta/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Smartphone className="size-4 text-terracotta-deep" aria-hidden="true" />
          {isAdvance ? "Advance payment pending" : "UPI payment pending"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {amountPaise != null && (
          <p className="text-lg font-semibold">
            {formatPaise(amountPaise)}
            {isAdvance && <span className="ml-2 text-xs font-normal text-muted-foreground">advance — balance on delivery</span>}
          </p>
        )}
        {state === "pending" || state === "verifying" ? (
          <>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin text-terracotta-deep" aria-hidden="true" />
              {state === "verifying" ? "Payment detected — verifying with the bank…" : "Waiting for your UPI payment…"}
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              This page updates automatically the moment the payment is verified — you can also close it and check
              the tracking page later. Payment links stay valid for a short window (shown on the payment page).
              {stockReleased && " Your 15-minute stock hold has passed; retrying re-reserves your pieces if they are still available."}
            </p>
            <Button asChild variant="outline" size="sm">
              <a href={hostedCheckoutUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" aria-hidden="true" />
                Open the payment page
              </a>
            </Button>
          </>
        ) : state === "expired" || state === "retrying" ? (
          <>
            <p className="text-sm leading-relaxed text-muted-foreground">
              The payment window for this order has expired. No money has left your account — generate a fresh
              payment link and try again, or contact us and we will help.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={retryPayment} disabled={state === "retrying"}>
                {state === "retrying" ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-4" aria-hidden="true" />}
                Try paying again
              </Button>
              <Button asChild variant="outline">
                <Link href="/pages/contact">Contact us</Link>
              </Button>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
