"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  updateAnnouncementSettings,
  updateCodSettings,
  updateLowStockSettings,
  updateShippingSettings,
  updateStoreSettings,
} from "@/actions/admin/settings";
import type { StoreSettings } from "@/lib/settings";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

function Section({
  title,
  description,
  busy,
  onSave,
  children,
}: {
  title: string;
  description: string;
  busy: boolean;
  onSave: () => void;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {children}
        <Button onClick={onSave} disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          Save
        </Button>
      </CardContent>
    </Card>
  );
}

export function SettingsForms({ settings }: { settings: StoreSettings }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);

  const [store, setStore] = React.useState({
    name: settings.store.name,
    tagline: settings.store.tagline,
    email: settings.store.email,
    phone: settings.store.phone,
    whatsappNumber: settings.store.whatsappNumber ?? "",
    address: settings.store.address,
    socialSameAs: settings.social.sameAs.join(", "),
  });
  const [announcement, setAnnouncement] = React.useState(settings.announcement);
  const [shipping, setShipping] = React.useState({
    freeThresholdRupees: String(settings.shipping.freeThresholdPaise / 100),
    bands: (settings.shipping.bands.length
      ? settings.shipping.bands
      : [{ maxKg: null, feePaise: 9900, label: "Up to 2 kg" }]
    ).map((b) => ({ maxKg: b.maxKg === null ? "" : String(b.maxKg), feeRupees: String(b.feePaise / 100), label: b.label })),
  });
  const [cod, setCod] = React.useState({
    enabled: settings.cod.enabled,
    maxOrderRupees: String(settings.cod.maxOrderPaise / 100),
    advancePercent: String(settings.cod.advancePercent),
    refundPolicyText: settings.cod.refundPolicyText,
    serviceablePincodes: settings.cod.serviceablePincodes.join(", "),
  });
  const [lowStock, setLowStock] = React.useState(String(settings.lowStockThreshold));

  async function run(key: string, fn: () => Promise<{ ok: boolean; error?: string }>, success: string) {
    setBusy(key);
    try {
      const result = await fn();
      if (result.ok) {
        toast.success(success);
        router.refresh();
      } else {
        toast.error(result.error ?? "Failed to save");
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-muted-foreground">Store details, shipping rules, COD and alerts. Changes appear on the storefront immediately.</p>
      </div>

      <Section
        title="Store details"
        description="Name, contact and the WhatsApp number used by the floating chat button and product enquiries."
        busy={busy === "store"}
        onSave={() => run("store", () => updateStoreSettings(store), "Store details saved")}
      >
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="st-social">Social profile URLs (for search-engine schema)</Label>
          <Input
            id="st-social"
            value={store.socialSameAs}
            onChange={(e) => setStore((s) => ({ ...s, socialSameAs: e.target.value }))}
            placeholder="e.g. https://instagram.com/sutaryarugs, https://facebook.com/sutaryarugs"
          />
          <p className="text-xs leading-relaxed text-muted-foreground">
            Comma separated https URLs. Shown to search engines as your official profiles (schema sameAs). Leave empty until you create them.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="st-name">Store name</Label>
            <Input id="st-name" value={store.name} onChange={(e) => setStore((s) => ({ ...s, name: e.target.value }))} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="st-tagline">Tagline</Label>
            <Input id="st-tagline" value={store.tagline} onChange={(e) => setStore((s) => ({ ...s, tagline: e.target.value }))} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="st-email">Support email</Label>
            <Input id="st-email" type="email" value={store.email} onChange={(e) => setStore((s) => ({ ...s, email: e.target.value }))} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="st-phone">Support phone</Label>
            <Input id="st-phone" value={store.phone} onChange={(e) => setStore((s) => ({ ...s, phone: e.target.value }))} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="st-wa">WhatsApp number</Label>
            <Input
              id="st-wa"
              value={store.whatsappNumber}
              onChange={(e) => setStore((s) => ({ ...s, whatsappNumber: e.target.value.replace(/\D/g, "") }))}
              placeholder="919876543210"
              inputMode="numeric"
            />
            <p className="text-xs text-muted-foreground">Digits only with country code. Empty = WhatsApp buttons hidden.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="st-address">Address</Label>
            <Input id="st-address" value={store.address} onChange={(e) => setStore((s) => ({ ...s, address: e.target.value }))} />
          </div>
        </div>
      </Section>

      <Section
        title="Announcement bar"
        description="The slim bar above the header on every storefront page."
        busy={busy === "announcement"}
        onSave={() => run("announcement", () => updateAnnouncementSettings(announcement), "Announcement saved")}
      >
        <div className="flex items-center gap-3">
          <Switch id="an-enabled" checked={announcement.enabled} onCheckedChange={(v) => setAnnouncement((a) => ({ ...a, enabled: v }))} />
          <Label htmlFor="an-enabled">Show announcement bar</Label>
        </div>
        <div className="space-y-2">
          <Label htmlFor="an-text">Text</Label>
          <Textarea id="an-text" rows={2} maxLength={160} value={announcement.text} onChange={(e) => setAnnouncement((a) => ({ ...a, text: e.target.value }))} />
        </div>
      </Section>

      <Section
        title="Shipping rules"
        description="Charged by total cart weight (from product weights). Free at or above the threshold. Leave the last band's weight empty for a catch-all."
        busy={busy === "shipping"}
        onSave={() => run("shipping", () => updateShippingSettings(shipping), "Shipping rules saved")}
      >
        <div className="max-w-56 space-y-2">
          <Label htmlFor="sh-free">Free shipping from (₹)</Label>
          <Input id="sh-free" inputMode="decimal" value={shipping.freeThresholdRupees} onChange={(e) => setShipping((s) => ({ ...s, freeThresholdRupees: e.target.value }))} />
        </div>
        <div className="space-y-3">
          {shipping.bands.map((band, i) => (
            <fieldset key={i} className="grid gap-2 rounded-xl border border-border/70 p-3 sm:grid-cols-3" aria-label={`Weight band ${i + 1}`}>
              <div className="space-y-1">
                <Label htmlFor={`band-kg-${i}`}>Up to (kg)</Label>
                <Input
                  id={`band-kg-${i}`}
                  inputMode="decimal"
                  value={band.maxKg}
                  onChange={(e) => setShipping((s) => ({ ...s, bands: s.bands.map((b, idx) => (idx === i ? { ...b, maxKg: e.target.value } : b)) }))}
                  placeholder="catch-all"
                  disabled={i !== shipping.bands.length - 1 && false}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`band-fee-${i}`}>Fee (₹)</Label>
                <Input
                  id={`band-fee-${i}`}
                  inputMode="decimal"
                  value={band.feeRupees}
                  onChange={(e) => setShipping((s) => ({ ...s, bands: s.bands.map((b, idx) => (idx === i ? { ...b, feeRupees: e.target.value } : b)) }))}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`band-label-${i}`}>Label (optional)</Label>
                <div className="flex gap-2">
                  <Input
                    id={`band-label-${i}`}
                    value={band.label}
                    onChange={(e) => setShipping((s) => ({ ...s, bands: s.bands.map((b, idx) => (idx === i ? { ...b, label: e.target.value } : b)) }))}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={`Remove band ${i + 1}`}
                    disabled={shipping.bands.length <= 1}
                    onClick={() => setShipping((s) => ({ ...s, bands: s.bands.filter((_, idx) => idx !== i) }))}
                  >
                    ×
                  </Button>
                </div>
              </div>
            </fieldset>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShipping((s) => ({ ...s, bands: [...s.bands, { maxKg: "", feeRupees: "0", label: "" }] }))}
          >
            Add band
          </Button>
        </div>
      </Section>

      <Section
        title="Cash on Delivery"
        description="Offered only when enabled, the order total is under the limit, and the pincode is serviceable. The advance is collected online at checkout; the balance on delivery."
        busy={busy === "cod"}
        onSave={() => run("cod", () => updateCodSettings(cod), "COD settings saved")}
      >
        <div className="flex items-center gap-3">
          <Switch id="cod-enabled" checked={cod.enabled} onCheckedChange={(v) => setCod((s) => ({ ...s, enabled: v }))} />
          <Label htmlFor="cod-enabled">Enable Cash on Delivery</Label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="cod-max">COD limit per order (₹)</Label>
            <Input id="cod-max" inputMode="decimal" value={cod.maxOrderRupees} onChange={(e) => setCod((s) => ({ ...s, maxOrderRupees: e.target.value }))} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cod-advance">Advance collected online (%)</Label>
            <Input
              id="cod-advance"
              inputMode="numeric"
              value={cod.advancePercent}
              onChange={(e) => setCod((s) => ({ ...s, advancePercent: e.target.value.replace(/\D/g, "") }))}
            />
            <p className="text-xs leading-relaxed text-muted-foreground">
              Whole number 1–100 (default 40). The server rounds the advance UP to the next paisa — the customer never pays less than this share.
            </p>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="cod-pincodes">Serviceable pincodes</Label>
          <Input
            id="cod-pincodes"
            value={cod.serviceablePincodes}
            onChange={(e) => setCod((s) => ({ ...s, serviceablePincodes: e.target.value }))}
            placeholder="e.g. 110001, 221401, 400001 (leave empty = all India)"
          />
          <p className="text-xs leading-relaxed text-muted-foreground">
            Comma or space separated 6-digit pincodes. Leave empty to allow COD everywhere in India.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="cod-refund">Advance refund policy (shown at checkout)</Label>
          <Textarea
            id="cod-refund"
            value={cod.refundPolicyText}
            onChange={(e) => setCod((s) => ({ ...s, refundPolicyText: e.target.value }))}
            rows={3}
            maxLength={600}
          />
          <p className="text-xs leading-relaxed text-muted-foreground">
            This text is displayed next to the COD option at checkout. Refunds are sent from your UPI app (the gateway is non-custodial) and recorded via the admin order page.
          </p>
        </div>
      </Section>

      <Section
        title="Low-stock alerts"
        description="Dashboard and product table flag variants at or below this count."
        busy={busy === "low"}
        onSave={() => run("low", () => updateLowStockSettings({ lowStockThreshold: lowStock }), "Low-stock threshold saved")}
      >
        <div className="max-w-56 space-y-2">
          <Label htmlFor="ls-threshold">Threshold (units)</Label>
          <Input id="ls-threshold" inputMode="numeric" value={lowStock} onChange={(e) => setLowStock(e.target.value.replace(/\D/g, ""))} />
        </div>
      </Section>
    </div>
  );
}
