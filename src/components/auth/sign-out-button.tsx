"use client";

import { Loader2, LogOut } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { signOutAndRedirect } from "@/lib/appwrite/auth-actions";

/**
 * Customer-facing sign out (storefront account area). Clears the Appwrite
 * session server-side (signOutAndRedirect deletes the session and the
 * httpOnly cookie) and lands on the public home page.
 */
export function CustomerSignOutButton({ className }: { className?: string }) {
  const [busy, setBusy] = React.useState(false);

  return (
    <Button
      type="button"
      variant="outline"
      className={className}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await signOutAndRedirect();
        } catch {
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <LogOut className="size-4" aria-hidden="true" />}
      Sign out
    </Button>
  );
}
