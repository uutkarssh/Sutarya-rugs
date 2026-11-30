import type { Metadata } from "next";

import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { AddressManager } from "@/components/storefront/address-manager";

export const metadata: Metadata = { title: "Your addresses", robots: { index: false } };

export default async function AccountAddressesPage() {
  const user = await getSessionUser();
  if (!user) return null;

  const addresses = await db.address.findMany({
    where: { profileId: user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });

  return <AddressManager addresses={addresses} />;
}
