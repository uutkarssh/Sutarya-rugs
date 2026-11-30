import "server-only";

import { cache } from "react";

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
  announcement: { text: string; enabled: boolean };
  shipping: {
    freeThresholdPaise: number;
    bands: { maxKg: number | null; feePaise: number; label: string }[];
  };
  cod: { enabled: boolean; maxOrderPaise: number };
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
  announcement: { text: DEFAULT_SETTINGS.announcementText, enabled: true },
  shipping: { freeThresholdPaise: DEFAULT_SETTINGS.freeShippingThresholdPaise, bands: [] },
  cod: { enabled: DEFAULT_SETTINGS.codEnabled, maxOrderPaise: DEFAULT_SETTINGS.codMaxOrderPaise },
  lowStockThreshold: DEFAULT_SETTINGS.lowStockThreshold,
};

function mergeSettings(rows: { key: string; value: unknown }[]): StoreSettings {
  const get = <T,>(key: string): T | undefined => {
    const row = rows.find((r) => r.key === key);
    return row ? (row.value as T) : undefined;
  };
  return {
    store: { ...FALLBACK_SETTINGS.store, ...get<StoreSettings["store"]>("store") },
    announcement: { ...FALLBACK_SETTINGS.announcement, ...get<StoreSettings["announcement"]>("announcement") },
    shipping: { ...FALLBACK_SETTINGS.shipping, ...get<StoreSettings["shipping"]>("shipping") },
    cod: { ...FALLBACK_SETTINGS.cod, ...get<StoreSettings["cod"]>("cod") },
    lowStockThreshold: get<number>("lowStockThreshold") ?? FALLBACK_SETTINGS.lowStockThreshold,
  };
}

/**
 * Single source of truth for store settings. The storefront reads exactly
 * what the admin writes (spec Section J). Cached per request.
 * Settings rows are keyed by $id = settings key (store, announcement, …).
 */
export const getStoreSettings = cache(async (): Promise<StoreSettings> => {
  const rows = await withData("settings.store", [] as { key: string; value: unknown }[], async () =>
    (await listRows(T.siteSettings)).map(mapSiteSetting),
  );
  if (rows.length === 0) return FALLBACK_SETTINGS;
  return mergeSettings(rows);
});
