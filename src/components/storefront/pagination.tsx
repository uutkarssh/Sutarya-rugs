import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";

/** Server-rendered pagination (URL-driven, shareable). */
export function Pagination({
  basePath,
  page,
  totalPages,
  searchParams,
}: {
  basePath: string;
  page: number;
  totalPages: number;
  searchParams: Record<string, string | string[] | undefined>;
}) {
  if (totalPages <= 1) return null;

  const makeHref = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams)) {
      if (k === "page") continue;
      if (v !== undefined) sp.set(k, Array.isArray(v) ? v.join(",") : v);
    }
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1,
  );

  return (
    <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-1.5">
      {page > 1 && (
        <Link
          href={makeHref(page - 1)}
          rel="prev"
          aria-label="Previous page"
          className="flex size-11 items-center justify-center rounded-lg border border-border bg-card transition-colors hover:bg-secondary/60 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </Link>
      )}
      {pages.map((p, i) => (
        <span key={p} className="flex items-center gap-1.5">
          {i > 0 && p - pages[i - 1] > 1 && <span className="px-1 text-muted-foreground">…</span>}
          <Link
            href={makeHref(p)}
            aria-current={p === page ? "page" : undefined}
            aria-label={`Page ${p}`}
            className={cn(
              "flex size-11 items-center justify-center rounded-lg border text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
              p === page
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card hover:bg-secondary/60",
            )}
          >
            {p}
          </Link>
        </span>
      ))}
      {page < totalPages && (
        <Link
          href={makeHref(page + 1)}
          rel="next"
          aria-label="Next page"
          className="flex size-11 items-center justify-center rounded-lg border border-border bg-card transition-colors hover:bg-secondary/60 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      )}
    </nav>
  );
}
