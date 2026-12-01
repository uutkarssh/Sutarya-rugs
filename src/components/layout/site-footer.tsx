import Link from "next/link";

import { COLLECTION_SEEDS, SUPPORT_EMAIL } from "@/lib/constants";

const HELP_LINKS = [
  { href: "/track-order", label: "Track Order" },
  { href: "/custom-order", label: "Custom Orders" },
  { href: "/wholesale", label: "Wholesale" },
  { href: "/pages/contact", label: "Contact Us" },
  { href: "/pages/faq", label: "FAQ" },
];

const POLICY_LINKS = [
  { href: "/pages/shipping-delivery-policy", label: "Shipping & Delivery" },
  { href: "/pages/refund-return-policy", label: "Refunds & Returns" },
  { href: "/pages/cancellation-policy", label: "Cancellation" },
  { href: "/pages/payment-information", label: "Payment Information" },
  { href: "/pages/privacy-policy", label: "Privacy Policy" },
  { href: "/pages/terms-of-service", label: "Terms of Service" },
];

/** Site footer: brand, collections, help, policies (spec Section I — Home). */
export function SiteFooter() {
  const rugs = COLLECTION_SEEDS.filter((c) => c.group === "RUGS");
  const handicrafts = COLLECTION_SEEDS.filter((c) => c.group === "HANDICRAFTS");

  // Bottom padding keeps the last footer line clear of the floating WhatsApp
  // button and the mobile bottom navigation, so nothing is permanently hidden.
  return (
    <footer className="mt-16 border-t border-border bg-card pb-44 lg:pb-20">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <p className="font-display text-xl font-semibold tracking-tight">
            Sutarya<span className="text-terracotta">.</span>
          </p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted-foreground">
            Handwoven rugs and handicrafts from weaver families of Bhadohi, Uttar Pradesh —
            the carpet belt of India.
          </p>
          <p className="mt-4 text-sm text-muted-foreground">
            <a href={`mailto:${SUPPORT_EMAIL}`} className="flex min-h-11 items-center underline-offset-4 hover:underline">
              {SUPPORT_EMAIL}
            </a>
          </p>
        </div>

        <nav aria-label="Rug collections">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Rugs</p>
          <ul className="mt-3 space-y-2">
            {rugs.map((c) => (
              <li key={c.slug}>
                <Link href={`/collections/${c.slug}`} className="flex min-h-11 items-center text-sm text-foreground/80 underline-offset-4 hover:underline">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Handicraft collections">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Handicrafts</p>
          <ul className="mt-3 space-y-2">
            {handicrafts.map((c) => (
              <li key={c.slug}>
                <Link href={`/collections/${c.slug}`} className="flex min-h-11 items-center text-sm text-foreground/80 underline-offset-4 hover:underline">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-6">
          <nav aria-label="Help">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Help</p>
            <ul className="mt-3 space-y-2">
              {HELP_LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="flex min-h-11 items-center text-sm text-foreground/80 underline-offset-4 hover:underline">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Policies">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Policies</p>
            <ul className="mt-3 space-y-2">
              {POLICY_LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="flex min-h-11 items-center text-sm text-foreground/80 underline-offset-4 hover:underline">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
      <div className="border-t border-border/60">
        <p className="mx-auto max-w-7xl px-4 py-5 text-center text-xs text-muted-foreground sm:px-6">
          © {new Date().getFullYear()} Sutarya Rugs · Handwoven in Bhadohi, Uttar Pradesh, India
        </p>
      </div>
    </footer>
  );
}
