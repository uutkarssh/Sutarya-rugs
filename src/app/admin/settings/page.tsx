import type { Metadata } from "next";

import { getStoreSettings } from "@/lib/settings";
import { SettingsForms } from "@/components/admin/settings-forms";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const settings = await getStoreSettings();
  return <SettingsForms settings={settings} />;
}
