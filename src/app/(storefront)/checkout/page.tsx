import type { Metadata } from "next";

import { CheckoutForm } from "@/components/storefront/checkout-form";
import { getSessionUser } from "@/lib/auth/session";
import { getStoreSettings } from "@/lib/settings";
import { isFamGatewayConfigured } from "@/lib/env";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false },
};

export default async function CheckoutPage() {
  const [user, settings] = await Promise.all([getSessionUser(), getStoreSettings()]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      <h1 className="font-display text-title font-medium tracking-tight sm:text-display">Checkout</h1>
      <p className="mt-2 max-w-xl text-sm text-muted-foreground">
        Guest checkout is fine — an account is only needed for order history and wishlist.
      </p>
      <div className="mt-8">
        <CheckoutForm
          prefill={user ? { email: user.email, name: user.name ?? "", phone: user.phone ?? "" } : null}
          codEnabled={settings.cod.enabled}
          onlineEnabled={isFamGatewayConfigured()}
        />
      </div>
    </div>
  );
}
