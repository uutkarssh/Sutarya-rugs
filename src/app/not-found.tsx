import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 py-16 text-center">
      <p className="font-display text-5xl font-medium tracking-tight text-terracotta">404</p>
      <h1 className="mt-4 font-display text-title font-medium tracking-tight">This page has been rewoven</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
        The page you are looking for doesn’t exist or has moved. Let’s get you back to the loom.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/">Back to home</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/collections">Browse collections</Link>
        </Button>
      </div>
    </div>
  );
}
