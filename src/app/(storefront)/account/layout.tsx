import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CustomerSignOutButton } from "@/components/auth/sign-out-button";
import { GuestAddressMerge } from "@/components/storefront/guest-address-merge";
import { getSessionUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Account", robots: { index: false } };

const TABS = [
  { href: "/account/orders", label: "Orders" },
  { href: "/account/addresses", label: "Addresses" },
  { href: "/account/profile", label: "Profile" },
];

/** Account area: session required (guests are pointed to sign in). */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?next=/account");
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:py-12">
      {/* Merge the guest device's remembered address into the account's
          address book, once, on first signed-in visit (Fix request 2 §4). */}
      <GuestAddressMerge enabled />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-title font-medium tracking-tight sm:text-display">Your account</h1>
          <p className="mt-1 truncate text-sm text-muted-foreground">{user.email}</p>
        </div>
        {/* Visible logout in the account header (shown on every account page). */}
        <CustomerSignOutButton className="shrink-0" />
      </div>
      <nav aria-label="Account sections" className="mt-6 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            className="shrink-0 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium transition-colors hover:border-ink/30 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <div className="mt-8">{children}</div>
    </div>
  );
}
