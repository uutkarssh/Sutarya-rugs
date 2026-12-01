"use client";

import { Skeleton } from "@/components/ui/skeleton";

/** Skeleton for the account area (session check + order list). */
export default function AccountLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading account">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-24 w-full rounded-card" />
      ))}
    </div>
  );
}
