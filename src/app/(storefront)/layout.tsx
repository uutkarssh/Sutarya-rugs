import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { WhatsAppFloat } from "@/components/layout/whatsapp-float";
import { DEFAULT_SETTINGS } from "@/lib/constants";

/**
 * Storefront shell: announcement bar, header, footer, mobile bottom nav and
 * the floating WhatsApp button (only when a number is configured).
 * Announcement text is a static default until the admin settings panel goes
 * live (Phase 6), which then becomes the source of truth.
 */
export default function StorefrontLayout({ children }: { children: React.ReactNode }) {
  const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? null;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader announcementText={DEFAULT_SETTINGS.announcementText} />
      <main className="flex-1 pb-24 lg:pb-0">{children}</main>
      <SiteFooter />
      <MobileBottomNav />
      <WhatsAppFloat number={whatsappNumber} />
    </div>
  );
}
