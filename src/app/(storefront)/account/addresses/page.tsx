import type { Metadata } from "next";
import { Query } from "node-appwrite";

import { listRows, T } from "@/lib/appwrite/tables";
import { mapAddress } from "@/lib/appwrite/models";
import { getSessionUser } from "@/lib/auth/session";
import { AddressManager } from "@/components/storefront/address-manager";

export const metadata: Metadata = { title: "Your addresses", robots: { index: false } };

export default async function AccountAddressesPage() {
  const user = await getSessionUser();
  if (!user) return null;

  const rows = await listRows(T.addresses, [Query.equal("profileId", user.id)]);
  const addresses = rows
    .map(mapAddress)
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.createdAt.getTime() - a.createdAt.getTime());

  return <AddressManager addresses={addresses} />;
}
