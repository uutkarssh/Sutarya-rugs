"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { markCodPaid, setOrderNotes, setOrderTracking, updateOrderStatus } from "@/actions/admin/orders";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { canTransition, ORDER_STATUS_LABELS, type OrderStatus } from "@/lib/orders-status";

/** Status transitions, tracking, COD collection and internal notes. */
export function OrderActions({
  orderId,
  currentStatus,
  paymentMethod,
  paymentStatus,
  courierName,
  trackingNumber,
  notes,
}: {
  orderId: string;
  currentStatus: OrderStatus;
  paymentMethod: "RAZORPAY" | "COD";
  paymentStatus: string;
  courierName: string;
  trackingNumber: string;
  notes: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState(currentStatus);
  const [statusNote, setStatusNote] = React.useState("");
  const [courier, setCourier] = React.useState(courierName);
  const [tracking, setTracking] = React.useState(trackingNumber);
  const [notesValue, setNotesValue] = React.useState(notes);

  const allowedNext = (Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).filter((s) => canTransition(currentStatus, s));

  async function run(key: string, fn: () => Promise<{ ok: boolean; error?: string }>, success: string) {
    setBusy(key);
    try {
      const result = await fn();
      if (result.ok) {
        toast.success(success);
        router.refresh();
      } else {
        toast.error(result.error ?? "Action failed");
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle>Status</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {allowedNext.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              This order is in a terminal state — no further transitions allowed.
            </p>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor={`status-${orderId}`}>Move to</Label>
                <Select value={status} onValueChange={(v) => setStatus(v as OrderStatus)}>
                  <SelectTrigger id={`status-${orderId}`} aria-label="New status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {allowedNext.map((s) => (
                      <SelectItem key={s} value={s}>{ORDER_STATUS_LABELS[s]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`note-${orderId}`}>Note (optional)</Label>
                <Input id={`note-${orderId}`} value={statusNote} onChange={(e) => setStatusNote(e.target.value)} placeholder="e.g. cancellation reason" maxLength={300} />
              </div>
              <Button
                className="w-full"
                disabled={busy !== null || status === currentStatus}
                onClick={() => run("status", () => updateOrderStatus({ orderId, status, note: statusNote }), "Status updated")}
              >
                {busy === "status" && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                Update status
              </Button>
              {status === "CANCELLED" && (
                <p className="text-xs text-muted-foreground">Cancelling an un-shipped order restores the reserved stock automatically.</p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Shipping</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor={`courier-${orderId}`}>Courier</Label>
              <Input id={`courier-${orderId}`} value={courier} onChange={(e) => setCourier(e.target.value)} placeholder="e.g. Delhivery" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`tracking-${orderId}`}>Tracking no.</Label>
              <Input id={`tracking-${orderId}`} value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="AWB" />
            </div>
          </div>
          <Button
            variant="outline"
            className="w-full"
            disabled={busy !== null || !courier.trim() || !tracking.trim()}
            onClick={() => run("tracking", () => setOrderTracking({ orderId, courierName: courier, trackingNumber: tracking }), "Tracking saved")}
          >
            {busy === "tracking" && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Save tracking
          </Button>
        </CardContent>
      </Card>

      {paymentMethod === "COD" && paymentStatus !== "PAID" && (
        <Card>
          <CardHeader><CardTitle>COD collection</CardTitle></CardHeader>
          <CardContent>
            <Button
              className="w-full"
              disabled={busy !== null}
              onClick={() => run("cod", () => markCodPaid({ orderId }), "Marked as paid")}
            >
              {busy === "cod" && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              Mark payment collected
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Internal notes</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            aria-label="Internal notes"
            value={notesValue}
            onChange={(e) => setNotesValue(e.target.value)}
            placeholder="Visible to admins only"
            rows={4}
            maxLength={1000}
          />
          <Button
            variant="outline"
            className="w-full"
            disabled={busy !== null || notesValue === notes}
            onClick={() => run("notes", () => setOrderNotes({ orderId, notes: notesValue }), "Notes saved")}
          >
            {busy === "notes" && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Save notes
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
