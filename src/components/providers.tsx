"use client";

import { Toaster as Sonner } from "sonner";

/** App-wide toast feedback (used by storefront and admin). */
export function Toaster() {
  return (
    <Sonner
      position="top-center"
      toastOptions={{
        classNames: {
          toast: "rounded-card border-border bg-card text-card-foreground shadow-lg",
          description: "text-muted-foreground",
        },
      }}
    />
  );
}
