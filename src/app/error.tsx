"use client";

import { useEffect } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Only the error digest is safe to log — no user data, no secrets.
    console.error("[sutarya] page error:", error.digest ?? error.message);
  }, [error]);

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 py-16 text-center">
      <h1 className="font-display text-title font-medium tracking-tight">Something came undone</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
        An unexpected error occurred. Please try again — if it keeps happening, contact us and
        we’ll fix it quickly.
      </p>
      {/* The digest identifies this exact error in the server logs — quote it
          when reporting so the matching stack trace can be found. */}
      {error.digest && (
        <p className="mt-3 text-xs text-muted-foreground/80">
          Reference: <span className="font-mono">{error.digest}</span>
        </p>
      )}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>Try again</Button>
        <Button asChild variant="outline">
          <Link href="/">Back to home</Link>
        </Button>
      </div>
    </div>
  );
}
