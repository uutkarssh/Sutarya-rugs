import type { ReactNode } from "react";
import Link from "next/link";

/** Minimal centered layout for auth pages. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <Link href="/" className="flex min-h-11 items-center font-display text-xl font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring/60 rounded-sm">
        Sutarya<span className="text-terracotta">.</span>
      </Link>
      <div className="mt-8 w-full max-w-md">{children}</div>
      <p className="mt-8 text-xs text-muted-foreground">
        <Link href="/" className="flex min-h-11 items-center underline-offset-4 hover:underline">← Back to the store</Link>
      </p>
    </div>
  );
}
