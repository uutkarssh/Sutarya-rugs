import type { Metadata } from "next";
import { Query } from "node-appwrite";

import { CheckoutForm } from "@/components/storefront/checkout-form";
import { getSessionUser } from "@/lib/auth/session";
import { getStoreSettings } from "@/lib/settings";
import { isFamGatewayConfigured } from "@/lib/env";
import { listRows, T } from "@/lib/appwrite/tables";
import { mapAddress } from "@/lib/appwrite/models";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false },
};

export default async function CheckoutPage() {
  const [user, settings] = await Promise.all([getSessionUser(), getStoreSettings()]);

  // Address book prefill (Fix request 2 §4): logged-in buyers see their saved
  // addresses in a "Deliver to" card and never retype them.
  const addressRows = user
    ? await listRows(T.addresses, [Query.equal("profileId", user.id), Query.orderDesc("$createdAt")])
    : [];
  const savedAddresses = addressRows.map(mapAddress).map((a) => ({
    id: a.id,
    name: a.name,
    phone: a.phone,
    line1: a.line1,
    line2: a.line2,
    city: a.city,
    state: a.state,
    pincode: a.pincode,
    country: a.country,
    isDefault: a.isDefault,
  }));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      <h1 className="font-display text-title font-medium tracking-tight sm:text-display">Checkout</h1>
      <p className="mt-2 max-w-xl text-sm text-muted-foreground">
        Guest checkout is fine — an account is only needed for order history and wishlist.
      </p>
      <div className="mt-8">
        <CheckoutForm
          prefill={user ? { email: user.email, name: user.name ?? "", phone: user.phone ?? "" } : null}
          savedAddresses={savedAddresses}
          defaultPincode={user?.defaultPincode ?? null}
          codEnabled={settings.cod.enabled && isFamGatewayConfigured()}
          onlineEnabled={isFamGatewayConfigured()}
          codSettings={{
            advancePercent: settings.cod.advancePercent,
            refundPolicyText: settings.cod.refundPolicyText,
          }}
        />
      </div>
    </div>
  );
}
