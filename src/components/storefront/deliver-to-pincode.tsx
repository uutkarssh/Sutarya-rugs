"use client";

import * as React from "react";
import { MapPin } from "lucide-react";

import { rememberPincode, useRememberedPincode } from "@/lib/delivery-pincode";

/**
 * Small "Deliver to 221401" control (Fix request 2 §4): reads the remembered
 * pincode reactively (useSyncExternalStore — every mounted control updates
 * together), lets the user change it in place, and persists the choice for
 * cart / product delivery check / checkout — the pincode is asked ONCE.
 */
export function DeliverToPincode({
  signedIn = false,
  serverPincode = null,
  onPincodeChange,
  className,
}: {
  signedIn?: boolean;
  /** Profile-stored pincode (server); wins over localStorage when present. */
  serverPincode?: string | null;
  onPincodeChange?: (pincode: string) => void;
  className?: string;
}) {
  const remembered = useRememberedPincode();
  const pincode = remembered ?? (serverPincode && /^[1-9]\d{5}$/.test(serverPincode) ? serverPincode : null);
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState("");

  function save(value: string) {
    if (!/^[1-9]\d{5}$/.test(value)) return;
    setEditing(false);
    rememberPincode(value, signedIn);
    onPincodeChange?.(value);
  }

  if (!pincode && !editing) {
    return (
      <button
        type="button"
        onClick={() => {
          setDraft("");
          setEditing(true);
        }}
        className={
          "inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-medium text-terracotta underline-offset-4 transition-colors hover:underline outline-none focus-visible:ring-2 focus-visible:ring-ring/60 " +
          (className ?? "")
        }
      >
        <MapPin className="size-4" aria-hidden="true" />
        Set delivery pincode
      </button>
    );
  }

  if (editing) {
    return (
      <form
        className={"flex items-center gap-1.5 " + (className ?? "")}
        onSubmit={(e) => {
          e.preventDefault();
          save(draft);
        }}
      >
        <label htmlFor="deliver-to-pincode" className="sr-only">
          Delivery pincode
        </label>
        <input
          id="deliver-to-pincode"
          inputMode="numeric"
          maxLength={6}
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
          placeholder="221401"
          className="h-11 w-28 rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
        />
        <button
          type="submit"
          disabled={!/^[1-9]\d{5}$/.test(draft)}
          className="h-11 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50"
        >
          Apply
        </button>
      </form>
    );
  }

  return (
    <div className={"flex min-h-11 flex-wrap items-center gap-1.5 text-sm " + (className ?? "")}>
      <MapPin className="size-4 text-terracotta" aria-hidden="true" />
      <span className="text-muted-foreground">Deliver to</span>
      <span className="font-semibold tabular-nums">{pincode}</span>
      <button
        type="button"
        onClick={() => {
          setDraft(pincode ?? "");
          setEditing(true);
        }}
        className="min-h-11 rounded-lg px-2 text-sm font-medium text-terracotta underline-offset-4 hover:underline outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        Change
      </button>
    </div>
  );
}
