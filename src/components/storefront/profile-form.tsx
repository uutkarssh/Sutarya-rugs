"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { updateProfile } from "@/actions/storefront/account";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ProfileForm({ initialName, initialPhone, email }: { initialName: string; initialPhone: string; email: string }) {
  const router = useRouter();
  const [name, setName] = React.useState(initialName);
  const [phone, setPhone] = React.useState(initialPhone);
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const result = await updateProfile({ name, phone });
      if (result.ok) {
        toast.success("Profile saved");
        router.refresh();
      } else {
        setErrors(result.fieldErrors ?? {});
        toast.error(result.error);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-card border border-border/60 bg-card p-6" noValidate>
      <div className="space-y-2">
        <Label htmlFor="pf-name">Name</Label>
        <Input id="pf-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
        {errors.name && <p className="text-xs font-medium text-destructive">{errors.name}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="pf-phone">Phone</Label>
        <Input id="pf-phone" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" />
        {errors.phone && <p className="text-xs font-medium text-destructive">{errors.phone}</p>}
      </div>
      <Button type="submit" disabled={busy}>
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        Save profile
      </Button>
      <p className="sr-only">Signed in as {email}</p>
    </form>
  );
}
