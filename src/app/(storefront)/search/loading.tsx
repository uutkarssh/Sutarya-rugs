import { Skeleton } from "@/components/ui/skeleton";

/** Instant skeleton for the search tab (dynamic render). */
export default function SearchLoading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12" aria-busy="true" aria-label="Loading search">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="mt-6 h-12 w-full max-w-xl rounded-card" />
      <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="space-y-3">
            <Skeleton className="aspect-square w-full rounded-card" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}
