import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { WhatsAppFloat } from "@/components/layout/whatsapp-float";
import { SetupBanner } from "@/components/layout/setup-banner";
import { CartSync } from "@/components/providers/cart-sync";
import { getStoreSettings } from "@/lib/settings";

/**
 * Storefront shell. Announcement text and the WhatsApp number come from the
 * admin-managed SiteSetting rows (single source of truth, spec Section J) —
 * the env var NEXT_PUBLIC_WHATSAPP_NUMBER is only a fallback for first boot.
 */
export default async function StorefrontLayout({ children }: { children: React.ReactNode }) {
  const settings = await getStoreSettings();
  const whatsappNumber = settings.store.whatsappNumber ?? process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? null;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader
        announcementText={settings.announcement.enabled ? settings.announcement.text : ""}
      />
      <SetupBanner />
      <main className="flex-1 pb-24 lg:pb-0">{children}</main>
      <SiteFooter />
      <MobileBottomNav />
      <WhatsAppFloat number={whatsappNumber} />
      <CartSync />
    </div>
  );
}
