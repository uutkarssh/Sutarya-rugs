import type { Metadata } from "next";

import { getStoreSettings } from "@/lib/settings";
import { SettingsForms } from "@/components/admin/settings-forms";

export const metadata: Metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  const settings = await getStoreSettings();
  return <SettingsForms settings={settings} />;
}
