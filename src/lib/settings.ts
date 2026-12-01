import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";

import { listRows, T } from "@/lib/appwrite/tables";
import { mapSiteSetting } from "@/lib/appwrite/models";
import { withData } from "@/lib/appwrite/client";
import { DEFAULT_SETTINGS } from "@/lib/constants";

/** Typed view of the SiteSetting rows the storefront and admin share. */
export type StoreSettings = {
  store: {
    name: string;
    tagline: string;
    email: string;
    phone: string;
    whatsappNumber: string | null;
    address: string;
  };
  social: { sameAs: string[] };
  announcement: { text: string; enabled: boolean };
  shipping: {
    freeThresholdPaise: number;
    bands: { maxKg: number | null; feePaise: number; label: string }[];
  };
  cod: {
    enabled: boolean;
    maxOrderPaise: number;
    /** Percent of the total collected online at checkout (1–100). */
    advancePercent: number;
    /** Policy text shown at checkout next to the COD option. */
    refundPolicyText: string;
    /** Empty = every valid Indian pincode is serviceable. */
    serviceablePincodes: string[];
  };
  lowStockThreshold: number;
};

/** Defaults used when the settings table is empty (fresh install). */
export const FALLBACK_SETTINGS: StoreSettings = {
  store: {
    name: "Sutarya Rugs",
    tagline: "Handwoven in Bhadohi",
    email: DEFAULT_SETTINGS.supportEmail,
    phone: DEFAULT_SETTINGS.supportPhone,
    whatsappNumber: null,
    address: "Bhadohi, Uttar Pradesh, India",
  },
  social: { sameAs: [] },
  announcement: { text: DEFAULT_SETTINGS.announcementText, enabled: true },
  shipping: { freeThresholdPaise: DEFAULT_SETTINGS.freeShippingThresholdPaise, bands: [] },
  cod: {
    enabled: DEFAULT_SETTINGS.codEnabled,
    maxOrderPaise: DEFAULT_SETTINGS.codMaxOrderPaise,
    advancePercent: DEFAULT_SETTINGS.codAdvancePercent,
    refundPolicyText: DEFAULT_SETTINGS.codRefundPolicyText,
    serviceablePincodes: DEFAULT_SETTINGS.codServiceablePincodes,
  },
  lowStockThreshold: DEFAULT_SETTINGS.lowStockThreshold,
};

function mergeSettings(rows: { key: string; value: unknown }[]): StoreSettings {
  const get = <T,>(key: string): T | undefined => {
    const row = rows.find((r) => r.key === key);
    return row ? (row.value as T) : undefined;
  };
  const cod = { ...FALLBACK_SETTINGS.cod, ...get<StoreSettings["cod"]>("cod") };
  return {
    store: { ...FALLBACK_SETTINGS.store, ...get<StoreSettings["store"]>("store") },
    social: { ...FALLBACK_SETTINGS.social, ...get<StoreSettings["social"]>("social") },
    announcement: { ...FALLBACK_SETTINGS.announcement, ...get<StoreSettings["announcement"]>("announcement") },
    shipping: { ...FALLBACK_SETTINGS.shipping, ...get<StoreSettings["shipping"]>("shipping") },
    cod: {
      ...cod,
      // Hard guard: an advance below 1% would create an unverified COD order.
      advancePercent: Math.min(100, Math.max(1, Math.round(Number(cod.advancePercent) || 40))),
      serviceablePincodes: Array.isArray(cod.serviceablePincodes) ? cod.serviceablePincodes : [],
    },
    lowStockThreshold: get<number>("lowStockThreshold") ?? FALLBACK_SETTINGS.lowStockThreshold,
  };
}

/** Cache tag — admin settings saves call revalidateTag("settings"). */
export const SETTINGS_CACHE_TAG = "settings";

const readSettings = unstable_cache(
  async (): Promise<StoreSettings> => {
    const rows = await withData("settings.store", [] as { key: string; value: unknown }[], async () =>
      (await listRows(T.siteSettings)).map(mapSiteSetting),
    );
    if (rows.length === 0) return FALLBACK_SETTINGS;
    return mergeSettings(rows);
  },
  ["store-settings-v1"],
  { tags: [SETTINGS_CACHE_TAG], revalidate: 300 },
);

/**
 * Single source of truth for store settings. The storefront reads exactly
 * what the admin writes (spec Section J). Cross-request cached (Fix request 2
 * §5 — the storefront layout ran a settings round-trip on EVERY page render,
 * which is what made tab switches slow); admin saves bust the cache via
 * revalidateTag. Per-request `cache` dedupes calls on top.
 */
export const getStoreSettings = cache(async (): Promise<StoreSettings> => readSettings());
