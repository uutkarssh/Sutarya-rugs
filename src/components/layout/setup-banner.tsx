import { AlertTriangle } from "lucide-react";

import { isDbConfigured } from "@/lib/appwrite/config";

/**
 * Rendered ONLY when the Appwrite environment variables are not configured
 * (e.g. a fresh Vercel deploy before the owner has set them). Keeps the
 * deployment honest: the storefront works and renders, but it explains why
 * the catalogue is empty instead of showing a crash or silent blanks.
 * Never rendered once Appwrite is connected.
 */
export function SetupBanner() {
  if (isDbConfigured()) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-amber-300/60 bg-amber-50 text-amber-950"
    >
      <div className="mx-auto flex max-w-7xl items-center gap-2.5 px-4 py-2.5 text-xs sm:px-6 sm:text-sm">
        <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
        <p>
          <span className="font-semibold">Setup mode.</span> The store database (Appwrite) is not connected
          yet, so the catalogue is empty. Set the environment variables listed in{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[0.85em]">
            docs/DEPLOYMENT.md
          </code>{" "}
          to go live.
        </p>
      </div>
    </div>
  );
}
