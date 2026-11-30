"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

import { createCoupon, deleteCoupon, updateCoupon } from "@/actions/admin/coupons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type CouponRow = {
  id: string;
  code: string;
  type: "PERCENT" | "FLAT";
  value: number;
  minOrderPaise: number;
  maxDiscountPaise: number | null;
  usageLimit: number | null;
  usedCount: number;
  startsAt: Date | null;
  expiresAt: Date | null;
  isActive: boolean;
};

type FormState = {
  code: string;
  type: "PERCENT" | "FLAT";
  valueRupees: string;
  minOrderRupees: string;
  maxDiscountRupees: string;
  usageLimit: string;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
};

const emptyForm: FormState = {
  code: "",
  type: "PERCENT",
  valueRupees: "10",
  minOrderRupees: "0",
  maxDiscountRupees: "",
  usageLimit: "",
  startsAt: "",
  expiresAt: "",
  isActive: true,
};

function valueLabel(c: CouponRow): string {
  return c.type === "PERCENT" ? `${c.value}% off` : `₹${(c.value / 100).toLocaleString("en-IN")} off`;
}

export function CouponManager({ coupons }: { coupons: CouponRow[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<FormState>(emptyForm);
  const [busy, setBusy] = React.useState(false);

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setOpen(true);
  }

  function openEdit(row: CouponRow) {
    setEditingId(row.id);
    setForm({
      code: row.code,
      type: row.type,
      valueRupees: row.type === "PERCENT" ? String(row.value) : String(row.value / 100),
      minOrderRupees: String(row.minOrderPaise / 100),
      maxDiscountRupees: row.maxDiscountPaise ? String(row.maxDiscountPaise / 100) : "",
      usageLimit: row.usageLimit ? String(row.usageLimit) : "",
      startsAt: row.startsAt ? row.startsAt.toISOString().slice(0, 10) : "",
      expiresAt: row.expiresAt ? row.expiresAt.toISOString().slice(0, 10) : "",
      isActive: row.isActive,
    });
    setOpen(true);
  }

  async function save() {
    setBusy(true);
    try {
      const payload = {
        code: form.code,
        type: form.type,
        valueRupees: form.valueRupees,
        minOrderRupees: form.minOrderRupees,
        maxDiscountRupees: form.maxDiscountRupees,
        usageLimit: form.usageLimit,
        startsAt: form.startsAt,
        expiresAt: form.expiresAt,
        isActive: form.isActive,
      };
      const result = editingId ? await updateCoupon(editingId, payload) : await createCoupon(payload);
      if (result.ok) {
        toast.success(editingId ? "Coupon updated" : "Coupon created");
        setOpen(false);
        router.refresh();
      } else {
        toast.error(result.error ?? "Failed to save");
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: CouponRow) {
    if (!window.confirm(`Delete coupon ${row.code}?`)) return;
    const result = await deleteCoupon(row.id);
    if (result.ok) {
      toast.success("Coupon deleted");
      router.refresh();
    } else {
      // Deletion blocked because orders reference it — action deactivated it.
      toast.error(result.error);
      router.refresh();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Coupons</h1>
          <p className="text-sm text-muted-foreground">{coupons.length} coupons · rules validated server-side at checkout</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="size-4" aria-hidden="true" /> New coupon
        </Button>
      </div>

      <div className="rounded-card border border-border/60 bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Discount</TableHead>
              <TableHead>Min order</TableHead>
              <TableHead>Usage</TableHead>
              <TableHead>Window</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right" aria-label="Row actions" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {coupons.length === 0 && (
              <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">No coupons yet.</TableCell></TableRow>
            )}
            {coupons.map((coupon) => (
              <TableRow key={coupon.id}>
                <TableCell className="font-medium">{coupon.code}</TableCell>
                <TableCell>
                  {valueLabel(coupon)}
                  {coupon.maxDiscountPaise ? <span className="block text-xs text-muted-foreground">cap ₹{coupon.maxDiscountPaise / 100}</span> : null}
                </TableCell>
                <TableCell>{coupon.minOrderPaise > 0 ? `₹${coupon.minOrderPaise / 100}` : "—"}</TableCell>
                <TableCell>
                  {coupon.usedCount}{coupon.usageLimit ? ` / ${coupon.usageLimit}` : ""}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {coupon.startsAt ? new Date(coupon.startsAt).toLocaleDateString("en-IN") : "—"} → {coupon.expiresAt ? new Date(coupon.expiresAt).toLocaleDateString("en-IN") : "∞"}
                </TableCell>
                <TableCell>
                  {coupon.isActive ? <Badge variant="success">Active</Badge> : <Badge variant="secondary">Inactive</Badge>}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => openEdit(coupon)}>Edit</Button>
                    <Button variant="outline" size="sm" className="text-destructive" onClick={() => remove(coupon)}>Delete</Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit coupon" : "New coupon"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="cp-code">Code *</Label>
              <Input id="cp-code" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase().trim() }))} placeholder="WELCOME10" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp-type">Type</Label>
              <select
                id="cp-type"
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as "PERCENT" | "FLAT" }))}
                className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                <option value="PERCENT">Percent off</option>
                <option value="FLAT">Flat ₹ off</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp-value">{form.type === "PERCENT" ? "Percent (1–100) *" : "Amount (₹) *"}</Label>
              <Input id="cp-value" inputMode="decimal" value={form.valueRupees} onChange={(e) => setForm((f) => ({ ...f, valueRupees: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp-min">Minimum order (₹)</Label>
              <Input id="cp-min" inputMode="decimal" value={form.minOrderRupees} onChange={(e) => setForm((f) => ({ ...f, minOrderRupees: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp-cap">Max discount (₹, optional)</Label>
              <Input id="cp-cap" inputMode="decimal" value={form.maxDiscountRupees} onChange={(e) => setForm((f) => ({ ...f, maxDiscountRupees: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp-limit">Usage limit (optional)</Label>
              <Input id="cp-limit" inputMode="numeric" value={form.usageLimit} onChange={(e) => setForm((f) => ({ ...f, usageLimit: e.target.value.replace(/\D/g, "") }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp-start">Starts (optional)</Label>
              <Input id="cp-start" type="date" value={form.startsAt} onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp-exp">Expires (optional)</Label>
              <Input id="cp-exp" type="date" value={form.expiresAt} onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))} />
            </div>
            <div className="flex items-center gap-3 sm:col-span-2">
              <Switch id="cp-active" checked={form.isActive} onCheckedChange={(v) => setForm((f) => ({ ...f, isActive: v }))} />
              <Label htmlFor="cp-active">Active</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {editingId ? "Save changes" : "Create coupon"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
