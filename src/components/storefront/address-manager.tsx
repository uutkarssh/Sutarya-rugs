"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { addAddress, deleteAddress, updateAddress } from "@/actions/storefront/account";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export type AddressRow = {
  id: string;
  name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  country: string;
  isDefault: boolean;
};

type FormState = {
  name: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  isDefault: boolean;
};

const emptyForm: FormState = { name: "", phone: "", line1: "", line2: "", city: "", state: "", pincode: "", country: "India", isDefault: false };

/** Address book (spec Section F: /account/addresses). Ownership enforced server-side. */
export function AddressManager({ addresses }: { addresses: AddressRow[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<FormState>(emptyForm);
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setErrors({});
    setOpen(true);
  }

  function openEdit(address: AddressRow) {
    setEditingId(address.id);
    setForm({
      name: address.name,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2 ?? "",
      city: address.city,
      state: address.state,
      pincode: address.pincode,
      country: address.country,
      isDefault: address.isDefault,
    });
    setErrors({});
    setOpen(true);
  }

  async function save() {
    setBusy(true);
    setErrors({});
    try {
      const result = editingId ? await updateAddress(editingId, form) : await addAddress(form);
      if (result.ok) {
        toast.success(editingId ? "Address updated" : "Address added");
        setOpen(false);
        router.refresh();
      } else {
        setErrors(result.fieldErrors ?? {});
        toast.error(result.error);
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove(address: AddressRow) {
    if (!window.confirm(`Delete the address for ${address.name}?`)) return;
    const result = await deleteAddress({ addressId: address.id });
    if (result.ok) {
      toast.success("Address deleted");
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={openCreate}>
          <Plus className="size-4" aria-hidden="true" /> Add address
        </Button>
      </div>

      {addresses.length === 0 ? (
        <p className="rounded-card border border-dashed border-sand-deep bg-card p-10 text-center text-sm text-muted-foreground">
          No saved addresses yet.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {addresses.map((address) => (
            <li key={address.id} className="rounded-card border border-border/60 bg-card p-5 text-sm">
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium">{address.name}</p>
                {address.isDefault && <Badge variant="terracotta">Default</Badge>}
              </div>
              <p className="mt-2 text-muted-foreground">
                {address.line1}{address.line2 ? `, ${address.line2}` : ""}<br />
                {address.city}, {address.state} {address.pincode}<br />
                {address.country} · {address.phone}
              </p>
              <div className="mt-4 flex gap-2">
                <Button variant="outline" size="sm" onClick={() => openEdit(address)}>
                  <Pencil className="size-3.5" aria-hidden="true" /> Edit
                </Button>
                <Button variant="outline" size="sm" className="text-destructive" onClick={() => remove(address)}>
                  <Trash2 className="size-3.5" aria-hidden="true" /> Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit address" : "New address"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="ad-name">Recipient name *</Label>
              <Input id="ad-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              {errors.name && <p className="text-xs font-medium text-destructive">{errors.name}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="ad-phone">Phone *</Label>
              <Input id="ad-phone" inputMode="numeric" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
              {errors.phone && <p className="text-xs font-medium text-destructive">{errors.phone}</p>}
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="ad-line1">House / flat, street *</Label>
              <Input id="ad-line1" value={form.line1} onChange={(e) => setForm((f) => ({ ...f, line1: e.target.value }))} />
              {errors.line1 && <p className="text-xs font-medium text-destructive">{errors.line1}</p>}
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="ad-line2">Landmark / area (optional)</Label>
              <Input id="ad-line2" value={form.line2} onChange={(e) => setForm((f) => ({ ...f, line2: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ad-city">City *</Label>
              <Input id="ad-city" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
              {errors.city && <p className="text-xs font-medium text-destructive">{errors.city}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="ad-state">State *</Label>
              <Input id="ad-state" value={form.state} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))} />
              {errors.state && <p className="text-xs font-medium text-destructive">{errors.state}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="ad-pincode">Pincode *</Label>
              <Input id="ad-pincode" inputMode="numeric" maxLength={6} value={form.pincode} onChange={(e) => setForm((f) => ({ ...f, pincode: e.target.value.replace(/\D/g, "") }))} />
              {errors.pincode && <p className="text-xs font-medium text-destructive">{errors.pincode}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="ad-country">Country</Label>
              <Input id="ad-country" value={form.country} onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))} />
            </div>
            <div className="flex items-center gap-3 sm:col-span-2">
              <Switch id="ad-default" checked={form.isDefault} onCheckedChange={(v) => setForm((f) => ({ ...f, isDefault: v }))} />
              <Label htmlFor="ad-default">Set as default</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {editingId ? "Save changes" : "Add address"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
