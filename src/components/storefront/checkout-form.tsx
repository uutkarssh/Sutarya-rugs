"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Banknote, Loader2, ShieldCheck, Smartphone } from "lucide-react";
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

type SavedAddress = {
  id: string;
  name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  country: string;
  isDefault: boolean;
};

export function CheckoutForm({
  prefill,
  savedAddresses,
  defaultPincode,
  codEnabled,
  onlineEnabled,
  codSettings,
}: {
  prefill: { email: string; name: string; phone: string } | null;
  savedAddresses: SavedAddress[];
  defaultPincode: string | null;
  codEnabled: boolean;
  onlineEnabled: boolean;
  codSettings: { advancePercent: number; refundPolicyText: string } | null;
}) {
  const router = useRouter();
  const { lines, hydrated } = useCart();
  const [paymentMethod, setPaymentMethod] = React.useState<"UPI" | "COD">(onlineEnabled ? "UPI" : "COD");
  const [couponCode, setCouponCode] = React.useState("");
  const [estimate, setEstimate] = React.useState<Estimate | null>(null);
  const [estimating, setEstimating] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  // "Deliver to" card (Fix request 2 §4): pick a saved address, edit the
  // choice, or enter a new one. Defaults to the default address, else the
  // guest's remembered address from localStorage.
  const [selectedAddressId, setSelectedAddressId] = React.useState<string | null>(
    () => savedAddresses.find((a) => a.isDefault)?.id ?? savedAddresses[0]?.id ?? null,
  );
  const [addressMode, setAddressMode] = React.useState<"card" | "form">(
    savedAddresses.length > 0 ? "card" : "form",
  );
  const [showPicker, setShowPicker] = React.useState(false);

  const form = useForm<CheckoutFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: prefill?.email ?? "",
      phone: prefill?.phone ?? "",
      address: { name: prefill?.name ?? "", phone: prefill?.phone ?? "", line1: "", line2: "", city: "", state: "", pincode: "", country: "India" },
    },
  });

  const pincode = form.watch("address.pincode");

  // Guest prefill from the remembered address on this device (after mount —
  // SSR renders the empty form, hydration fills it once). The remembered
  // PINCODE covers buyers who never typed a full address on this device.
  React.useEffect(() => {
    if (savedAddresses.length > 0) return;
    try {
      const raw = window.localStorage.getItem("sr_guest_address");
      const guest = raw
        ? (JSON.parse(raw) as Partial<CheckoutFormValues["address"]> & { email?: string })
        : null;
      const rememberedPincode = window.localStorage.getItem("sr_pincode");
      if (!guest && !rememberedPincode) return;
      form.reset({
        email: form.getValues("email") || guest?.email || "",
        phone: form.getValues("phone") || guest?.phone || "",
        address: {
          name: guest?.name ?? form.getValues("address.name"),
          phone: guest?.phone ?? form.getValues("address.phone"),
          line1: guest?.line1 ?? "",
          line2: guest?.line2 ?? "",
          city: guest?.city ?? "",
          state: guest?.state ?? "",
          pincode: guest?.pincode ?? rememberedPincode ?? defaultPincode ?? "",
          country: "India",
        },
      });
    } catch {
      /* non-fatal */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the remembered pincode in sync when the customer edits it here.
  React.useEffect(() => {
    if (/^[1-9]\d{5}$/.test(pincode)) {
      try {
        window.localStorage.setItem("sr_pincode", pincode);
      } catch {
        /* non-fatal */
      }
    }
  }, [pincode]);

  const selectedAddress = savedAddresses.find((a) => a.id === selectedAddressId) ?? null;

  // The form's address fields are the source of truth; choosing a saved
  // address loads its values INTO the form (the server re-validates).
  function applySavedAddress(address: SavedAddress) {
    setSelectedAddressId(address.id);
    setShowPicker(false);
    setAddressMode("card");
    form.setValue("address.name", address.name, { shouldValidate: true });
    form.setValue("address.phone", address.phone, { shouldValidate: true });
    form.setValue("address.line1", address.line1, { shouldValidate: true });
    form.setValue("address.line2", address.line2 ?? "", { shouldValidate: false });
    form.setValue("address.city", address.city, { shouldValidate: true });
    form.setValue("address.state", address.state, { shouldValidate: true });
    form.setValue("address.pincode", address.pincode, { shouldValidate: true });
    form.setValue("address.country", "India");
  }

  // Preload the default address once on mount.
  React.useEffect(() => {
    const initial = savedAddresses.find((a) => a.id === selectedAddressId);
    if (initial && form.getValues("address.line1") === "") applySavedAddress(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  async function placeOrder(values: CheckoutFormValues) {
    if (lines.length === 0) {
      toast.error("Your bag is empty");
      return;
    }
    if (paymentMethod === "UPI" && !onlineEnabled) {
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
        paymentUrl?: string | null;
      } = await res.json().catch(() => ({}));

      if (!res.ok || !json.ok || !json.orderNumber) {
        toast.error(json.error ?? "Checkout failed. Please try again.");
        return;
      }

      if (json.orderNumber) {
        try {
          const guestAddress = { ...values.address, email: values.email };
          localStorage.setItem("sr_guest_address", JSON.stringify(guestAddress));
          if (/^[1-9]\d{5}$/.test(values.address.pincode)) {
            localStorage.setItem("sr_pincode", values.address.pincode);
          }
        } catch {
          /* localStorage unavailable — non-fatal */
        }
      }

      if (paymentMethod === "COD") {
        toast.success("Order started!", { description: `Order ${json.orderNumber} — complete the advance payment to confirm it.` });
        router.push(`/order/${json.orderNumber}`);
        router.refresh();
        return;
      }

      // UPI: the server created a FamGateway session — the hosted checkout
      // page shows the QR / UPI intent and watches for the payment. No
      // payment secrets ever reach the browser.
      if (!json.paymentUrl) {
        toast.error("Could not open the payment page. Your order is saved — retry payment from your order page.");
        router.push(`/order/${json.orderNumber}`);
        return;
      }
      window.location.href = json.paymentUrl;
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

          {/* Address — saved "Deliver to" card when the buyer has an address
              book (Fix request 2 §4), full form otherwise. */}
          {addressMode === "card" && selectedAddress ? (
            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
                <CardTitle>Delivering to</CardTitle>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setShowPicker((v) => !v)}>
                    Change
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSelectedAddressId(null);
                      setAddressMode("form");
                    }}
                  >
                    New address
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-xl border border-border p-4 text-sm leading-relaxed">
                  <p className="font-medium">{selectedAddress.name}</p>
                  <p className="text-muted-foreground">
                    {selectedAddress.line1}{selectedAddress.line2 ? `, ${selectedAddress.line2}` : ""}
                    <br />
                    {selectedAddress.city}, {selectedAddress.state} {selectedAddress.pincode}
                    <br />
                    {selectedAddress.country} · {selectedAddress.phone}
                  </p>
                  {selectedAddress.isDefault && <p className="mt-2 text-xs text-muted-foreground">Default address</p>}
                </div>
                {showPicker && (
                  <ul className="space-y-2" aria-label="Saved addresses">
                    {savedAddresses.map((address) => (
                      <li key={address.id}>
                        <button
                          type="button"
                          onClick={() => applySavedAddress(address)}
                          className={
                            "min-h-11 w-full rounded-xl border p-3 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 " +
                            (address.id === selectedAddress.id ? "border-primary bg-secondary/40" : "border-border hover:bg-secondary/40")
                          }
                        >
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{address.name}</span>
                            {address.isDefault && (
                              <span className="rounded-full bg-terracotta-soft px-2 py-0.5 text-[10px] font-semibold text-terracotta-deep">DEFAULT</span>
                            )}
                          </span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {address.line1}, {address.city} · {address.pincode}
                          </span>
                        </button>
                      </li>
                    ))}
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAddressId(null);
                          setAddressMode("form");
                          setShowPicker(false);
                        }}
                        className="min-h-11 w-full rounded-xl border border-dashed border-sand-deep p-3 text-left text-sm font-medium text-terracotta outline-none transition-colors hover:bg-secondary/40 focus-visible:ring-2 focus-visible:ring-ring/60"
                      >
                        + Deliver to a new address
                      </button>
                    </li>
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
                <CardTitle>{savedAddresses.length > 0 ? "New shipping address" : "Shipping address"}</CardTitle>
                {savedAddresses.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setAddressMode("card");
                      const restore = savedAddresses.find((a) => a.id === selectedAddressId) ?? savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0];
                      if (restore) applySavedAddress(restore);
                    }}
                  >
                    Use a saved address
                  </Button>
                )}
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
          )}

          {/* Payment */}
          <Card>
            <CardHeader>
              <CardTitle>Payment</CardTitle>
            </CardHeader>
            <CardContent>
              <RadioGroup
                value={paymentMethod}
                onValueChange={(v) => setPaymentMethod(v as "UPI" | "COD")}
                className="grid gap-3 sm:grid-cols-2"
              >
                {onlineEnabled && (
                  <label className="flex min-h-20 cursor-pointer items-start gap-3 rounded-xl border border-border p-4 has-[[data-state=checked]]:border-primary">
                    <RadioGroupItem value="UPI" className="mt-1" />
                    <span>
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <Smartphone className="size-4" aria-hidden="true" /> Pay with UPI
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        Scan the QR or use any UPI app (PhonePe, Google Pay, Paytm). Verified automatically by the bank reference.
                      </span>
                    </span>
                  </label>
                )}
                {codEnabled && (
                  <label className="flex min-h-20 cursor-pointer items-start gap-3 rounded-xl border border-border p-4 has-[[data-state=checked]]:border-primary">
                    <RadioGroupItem value="COD" className="mt-1" />
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <Banknote className="size-4" aria-hidden="true" /> Cash on Delivery
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {codSettings
                          ? `Pay ${codSettings.advancePercent}% advance online now — the courier collects the rest on delivery.`
                          : "Pay an advance online now — the courier collects the rest on delivery."}
                      </span>
                      {codSettings?.refundPolicyText && (
                        <span className="mt-2 block rounded-lg bg-secondary/60 p-2 text-xs leading-relaxed text-muted-foreground">
                          <strong className="font-medium text-foreground">Advance refund policy:</strong>{" "}
                          {codSettings.refundPolicyText}
                        </span>
                      )}
                    </span>
                  </label>
                )}
              </RadioGroup>
            </CardContent>
          </Card>

          <Button type="submit" size="lg" className="w-full" disabled={busy || estimating}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {paymentMethod === "COD" ? "Pay advance & place order" : "Pay securely"}
            {freshEstimate &&
              ` · ${formatPaise(
                paymentMethod === "COD" && codSettings
                  ? Math.ceil((freshEstimate.totalPaise * codSettings.advancePercent) / 100)
                  : freshEstimate.totalPaise,
              )}`}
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
                {paymentMethod === "COD" && codSettings && (
                  <div className="flex justify-between text-sm">
                    <dt className="text-muted-foreground">Pay now ({codSettings.advancePercent}% advance)</dt>
                    <dd className="font-medium">{formatPaise(Math.ceil((freshEstimate.totalPaise * codSettings.advancePercent) / 100))}</dd>
                  </div>
                )}
                {paymentMethod === "COD" && codSettings && (
                  <div className="flex justify-between text-sm">
                    <dt className="text-muted-foreground">Pay on delivery</dt>
                    <dd>{formatPaise(freshEstimate.totalPaise - Math.ceil((freshEstimate.totalPaise * codSettings.advancePercent) / 100))}</dd>
                  </div>
                )}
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
