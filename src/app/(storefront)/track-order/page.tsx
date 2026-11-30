import type { Metadata } from "next";

import { TrackOrderForm } from "@/components/storefront/track-order-form";

export const metadata: Metadata = {
  title: "Track your order",
  description: "Track your Sutarya Rugs order with the order number and the email or phone used at checkout.",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function TrackOrderPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const initial = Array.isArray(sp.order) ? sp.order[0] : (sp.order as string | undefined);

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 lg:py-16">
      <h1 className="font-display text-title font-medium tracking-tight sm:text-display">Track your order</h1>
      <p className="mt-2 text-sm text-muted-foreground sm:text-base">
        Enter your order number and the email or phone you used at checkout.
      </p>
      <div className="mt-8">
        <TrackOrderForm initialOrderNumber={initial} />
      </div>
    </div>
  );
}
