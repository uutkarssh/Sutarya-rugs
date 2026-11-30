"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";

/** Debounced search box that drives /search?q= (URL is the state). */
export function SearchBox({ initialQuery, autoFocus = false }: { initialQuery: string; autoFocus?: boolean }) {
  const router = useRouter();
  const [value, setValue] = React.useState(initialQuery);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      const q = value.trim();
      if (q.length >= 2) {
        router.replace(`/search?q=${encodeURIComponent(q)}`, { scroll: false });
      } else if (q.length === 0 && initialQuery) {
        router.replace("/search", { scroll: false });
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [value, router, initialQuery]);

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const q = value.trim();
        if (q.length >= 2) router.push(`/search?q=${encodeURIComponent(q)}`);
      }}
      className="relative"
    >
      <label htmlFor="search-input" className="sr-only">
        Search products
      </label>
      <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        id="search-input"
        type="search"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Search rugs, kilims, materials…"
        className="h-12 rounded-full pl-11 text-base"
        autoComplete="off"
      />
    </form>
  );
}
