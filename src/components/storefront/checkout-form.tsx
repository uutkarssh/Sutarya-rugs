"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Banknote, CreditCard, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { useCart } from "@/hooks/use-cart";
import { formatPaise } from "@/lib/money";
import { indianPhoneSchema } from "@/lib/validation/auth";
import { z } from "zod";

// Transform-free schema (no .default()) so zodResolver generics stay simple.
const formSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  phone: indianPhoneSchema,
  address: z.object({
    name: z.string().trim().min(2, "Enter the recipient's name").max(100),
    phone: indianPhoneSchema,
    line1: z.string().trim().min(4, "Enter house / flat and street").max(200),
    line2: z.string().trim().max(200),
    city: z.string().trim().min(2, "Enter the city").max(100),
    state: z.string().trim().min(2, "Enter the state").max(100),
    pincode: z.string().regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit pincode"),
    country: z.literal("India"),
  }),
});

type CheckoutFormValues = z.infer<typeof formSchema>;

type Estimate = {
  pincode: string;
  couponCode: string;
  linesKey: string;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  totalPaise: number;
  couponApplied: boolean;
  couponError: string | null;
  stockIssue: string | null;
  unavailable: boolean;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export function CheckoutForm({
  prefill,
  codEnabled,
  razorpayKeyId,
}: {
  prefill: { email: string; name: string; phone: string } | null;
  codEnabled: boolean;
  razorpayKeyId: string | null;
}) {
  const router = useRouter();
  const { lines, hydrated } = useCart();
  const [paymentMethod, setPaymentMethod] = React.useState<"RAZORPAY" | "COD">(razorpayKeyId ? "RAZORPAY" : "COD");
  const [couponCode, setCouponCode] = React.useState("");
  const [estimate, setEstimate] = React.useState<Estimate | null>(null);
  const [estimating, setEstimating] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const form = useForm<CheckoutFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: prefill?.email ?? "",
      phone: prefill?.phone ?? "",
      address: { name: prefill?.name ?? "", phone: prefill?.phone ?? "", line1: "", line2: "", city: "", state: "", pincode: "", country: "India" },
    },
  });

  const pincode = form.watch("address.pincode");

  const linesKey = lines.map((l) => `${l.variantSku}:${l.quantity}`).join("|");
  // Only display an estimate that matches the CURRENT inputs; stale results
  // (old pincode / coupon / lines) are ignored at render time.
  const freshEstimate =
    estimate && estimate.pincode === pincode && estimate.couponCode === couponCode && estimate.linesKey === linesKey
      ? estimate
      : null;

  // Server-side estimate whenever lines / pincode / coupon change (spec K.1 —
  // the client displays; the server computes).
  React.useEffect(() => {
    if (!hydrated || lines.length === 0 || !/^[1-9]\d{5}$/.test(pincode)) return;

    const currentKey = lines.map((l) => `${l.variantSku}:${l.quantity}`).join("|");
    const timer = setTimeout(async () => {
      setEstimating(true);
      try {
        const res = await fetch("/api/cart/estimate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lines: lines.map((l) => ({ sku: l.variantSku, quantity: l.quantity })),
            pincode,
            couponCode: couponCode || undefined,
          }),
        });
        const json: Omit<Estimate, "pincode" | "couponCode" | "linesKey"> & { error?: string } = await res
          .json()
          .catch(() => ({}));
        if (res.ok) {
          setEstimate({ ...json, pincode, couponCode, linesKey: currentKey });
        }
      } finally {
        setEstimating(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [hydrated, lines, pincode, couponCode]);

  function loadRazorpayScript(): Promise<boolean> {
    return new Promise((resolve) => {
      if (window.Razorpay) return resolve(true);
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  }

  async function placeOrder(values: CheckoutFormValues) {
    if (lines.length === 0) {
      toast.error("Your bag is empty");
      return;
    }
    if (paymentMethod === "RAZORPAY" && !razorpayKeyId) {
      toast.error("Online payment is not available right now. Please choose Cash on Delivery.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: lines.map((l) => ({ sku: l.variantSku, quantity: l.quantity })),
          email: values.email,
          phone: values.phone,
          address: { ...values.address, line2: values.address.line2 ?? "" },
          couponCode: couponCode || undefined,
          paymentMethod,
        }),
      });
      const json: {
        ok?: boolean;
        orderNumber?: string;
        error?: string;
        razorpay?: { orderId: string; amount: number };
      } = await res.json().catch(() => ({}));

      if (!res.ok || !json.ok || !json.orderNumber) {
        toast.error(json.error ?? "Checkout failed. Please try again.");
        return;
      }

      if (paymentMethod === "COD") {
        toast.success("Order placed!", { description: `Order ${json.orderNumber}` });
        router.push(`/order/${json.orderNumber}`);
        router.refresh();
        return;
      }

      // Online payment: open Razorpay Checkout.
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay || !json.razorpay) {
        toast.error("Could not open the payment window. Your order is saved — retry payment from your order page.");
        router.push(`/order/${json.orderNumber}`);
        return;
      }

      const rzp = new window.Razorpay({
        key: razorpayKeyId,
        amount: json.razorpay.amount,
        currency: "INR",
        name: "Sutarya Rugs",
        description: `Order ${json.orderNumber}`,
        order_id: json.razorpay.orderId,
        prefill: { name: values.address.name, email: values.email, contact: values.phone },
        theme: { color: "#141414" },
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const verifyRes = await fetch("/api/checkout/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              orderNumber: json.orderNumber,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            }),
          });
          const verify: { ok?: boolean; error?: string } = await verifyRes.json().catch(() => ({}));
          if (verifyRes.ok && verify.ok) {
            toast.success("Payment verified — order confirmed!");
            router.push(`/order/${json.orderNumber}`);
            router.refresh();
          } else {
            toast.error(verify.error ?? "Payment verification is pending. Your order page has the status.");
            router.push(`/order/${json.orderNumber}`);
          }
        },
        modal: {
          ondismiss: () => {
            toast.info("Payment window closed", {
              description: "Your order is saved. Complete the payment from your order page.",
            });
            router.push(`/order/${json.orderNumber}`);
          },
        },
      });
      rzp.open();
    } finally {
      setBusy(false);
    }
  }

  if (hydrated && lines.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-4 p-12 text-center">
          <p className="font-display text-lg font-semibold">Your bag is empty</p>
          <p className="text-sm text-muted-foreground">Add a rug or two before checking out.</p>
          <Button asChild>
            <Link href="/collections">Browse collections</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <Form {...form}>
        <form onSubmit={form.handleSubmit(placeOrder)} className="space-y-6" noValidate>
          {/* Contact */}
          <Card>
            <CardHeader>
              <CardTitle>Contact</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email *</FormLabel>
                    <FormControl>
                      <Input type="email" autoComplete="email" placeholder="you@example.com" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Phone (10 digits) *</FormLabel>
                    <FormControl>
                      <Input inputMode="numeric" autoComplete="tel" placeholder="98765 43210" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          {/* Address */}
          <Card>
            <CardHeader>
              <CardTitle>Shipping address</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="address.name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Recipient name *</FormLabel>
                    <FormControl>
                      <Input autoComplete="name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="address.phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Phone on delivery *</FormLabel>
                    <FormControl>
                      <Input inputMode="numeric" placeholder="98765 43210" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="address.line1"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>House / flat, street *</FormLabel>
                    <FormControl>
                      <Input autoComplete="address-line1" placeholder="12, Weaver’s Lane" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="address.line2"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Landmark / area (optional)</FormLabel>
                    <FormControl>
                      <Input autoComplete="address-line2" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="address.city"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>City *</FormLabel>
                    <FormControl>
                      <Input autoComplete="address-level2" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="address.state"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>State *</FormLabel>
                    <FormControl>
                      <Input autoComplete="address-level1" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="address.pincode"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Pincode *</FormLabel>
                    <FormControl>
                      <Input inputMode="numeric" maxLength={6} autoComplete="postal-code" placeholder="221401" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>
          </Card>

          {/* Payment */}
          <Card>
            <CardHeader>
              <CardTitle>Payment</CardTitle>
            </CardHeader>
            <CardContent>
              <RadioGroup
                value={paymentMethod}
                onValueChange={(v) => setPaymentMethod(v as "RAZORPAY" | "COD")}
                className="grid gap-3 sm:grid-cols-2"
              >
                {razorpayKeyId && (
                  <label className="flex min-h-20 cursor-pointer items-start gap-3 rounded-xl border border-border p-4 has-[[data-state=checked]]:border-primary">
                    <RadioGroupItem value="RAZORPAY" className="mt-1" />
                    <span>
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <CreditCard className="size-4" aria-hidden="true" /> Pay online
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        UPI, cards and netbanking via Razorpay. Secured by signature verification.
                      </span>
                    </span>
                  </label>
                )}
                {codEnabled && (
                  <label className="flex min-h-20 cursor-pointer items-start gap-3 rounded-xl border border-border p-4 has-[[data-state=checked]]:border-primary">
                    <RadioGroupItem value="COD" className="mt-1" />
                    <span>
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <Banknote className="size-4" aria-hidden="true" /> Cash on Delivery
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        Pay the courier when your rug arrives. Available on eligible orders.
                      </span>
                    </span>
                  </label>
                )}
              </RadioGroup>
            </CardContent>
          </Card>

          <Button type="submit" size="lg" className="w-full" disabled={busy || estimating}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {paymentMethod === "COD" ? "Place order" : "Pay securely"}
            {freshEstimate && ` · ${formatPaise(freshEstimate.totalPaise)}`}
          </Button>
          <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Prices and totals are computed on our server — never in your browser.
          </p>
        </form>
      </Form>

      {/* Review */}
      <aside aria-label="Order review" className="h-fit space-y-4 lg:sticky lg:top-28">
        <Card>
          <CardHeader>
            <CardTitle>Your bag</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="space-y-3">
              {lines.map((line) => (
                <li key={line.variantSku} className="flex items-center gap-3">
                  {line.imageUrl && (
                    <Image src={line.imageUrl} alt="" width={44} height={44} className="size-11 rounded-lg object-cover" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{line.productName}</p>
                    <p className="text-xs text-muted-foreground">
                      {line.variantLabel} × {line.quantity}
                    </p>
                  </div>
                  <p className="text-sm font-semibold">{formatPaise(line.pricePaise * line.quantity)}</p>
                </li>
              ))}
            </ul>

            <Separator />

            <div className="space-y-2">
              <label htmlFor="coupon" className="text-sm font-medium">
                Coupon code
              </label>
              <div className="flex gap-2">
                <Input
                  id="coupon"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase().trim())}
                  placeholder="e.g. WELCOME10"
                  className="h-10"
                />
              </div>
              {freshEstimate?.couponError && (
                <p className="text-xs font-medium text-destructive">{freshEstimate.couponError}</p>
              )}
              {freshEstimate?.couponApplied && (
                <p className="text-xs font-medium text-emerald-700">
                  Coupon applied — you save {formatPaise(freshEstimate.discountPaise)}
                </p>
              )}
            </div>

            <Separator />

            {!/^[1-9]\d{5}$/.test(pincode) ? (
              <p className="text-sm text-muted-foreground">Enter your pincode to see shipping and totals.</p>
            ) : estimating || !freshEstimate ? (
              <p className="text-sm text-muted-foreground">Calculating…</p>
            ) : (
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd>{formatPaise(freshEstimate.subtotalPaise)}</dd>
                </div>
                {freshEstimate?.discountPaise > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <dt>Discount</dt>
                    <dd>−{formatPaise(freshEstimate?.discountPaise)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Shipping</dt>
                  <dd>{freshEstimate.shippingPaise === 0 ? "Free" : formatPaise(freshEstimate.shippingPaise)}</dd>
                </div>
                <Separator />
                <div className="flex justify-between text-base font-semibold">
                  <dt>Total</dt>
                  <dd>{formatPaise(freshEstimate.totalPaise)}</dd>
                </div>
              </dl>
            )}
            {estimate?.stockIssue && (
              <p className="rounded-lg bg-amber-50 p-2 text-xs font-medium text-amber-800">{freshEstimate?.stockIssue}</p>
            )}
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
