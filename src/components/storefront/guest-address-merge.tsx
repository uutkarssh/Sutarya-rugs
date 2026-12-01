"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { addAddress } from "@/actions/storefront/account";
import { clearGuestAddress, readGuestAddress } from "@/lib/delivery-pincode";

/**
 * Guest address merge (Fix request 2 §4): when a customer who checked out as a
 * guest signs in (or signs up), the address remembered on THIS device is
 * merged into their address book — exactly once, then removed from storage.
 * Nothing is saved that the user did not submit themselves at checkout.
 */
export function GuestAddressMerge({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [done, setDone] = React.useState(false);

  React.useEffect(() => {
    if (!enabled || done) return;
    const guest = readGuestAddress();
    if (!guest) return; // nothing to merge — the effect runs once, no loop

    let cancelled = false;
    (async () => {
      try {
        const result = await addAddress({
          name: guest.name,
          phone: guest.phone,
          line1: guest.line1,
          line2: guest.line2 ?? "",
          city: guest.city,
          state: guest.state,
          pincode: guest.pincode,
          country: guest.country || "India",
          isDefault: false,
        });
        if (!cancelled && result.ok) {
          clearGuestAddress();
          router.refresh();
        }
      } catch {
        /* offline — the address stays in storage and merges on the next visit */
      } finally {
        if (!cancelled) setDone(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, done, router]);

  return null;
}
