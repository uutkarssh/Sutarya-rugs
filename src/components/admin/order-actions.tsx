"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { markCodPaid, refundCodAdvance, setOrderNotes, setOrderTracking, updateOrderStatus } from "@/actions/admin/orders";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { canTransition, ORDER_STATUS_LABELS, type OrderStatus } from "@/lib/orders-status";
import { formatPaise } from "@/lib/money";

/** Status transitions, tracking, COD balance collection, advance refund and notes. */
export function OrderActions({
  orderId,
  currentStatus,
  paymentMethod,
  paymentStatus,
  courierName,
  trackingNumber,
  notes,
  advancePaise,
  balanceDuePaise,
  readOnly = false,
}: {
  orderId: string;
  currentStatus: OrderStatus;
  paymentMethod: "UPI" | "COD";
  paymentStatus: string;
  courierName: string;
  trackingNumber: string;
  notes: string;
  advancePaise: number | null;
  balanceDuePaise: number | null;
  /** Abandoned checkouts are read-only (Fix request 2 §2). */
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState(currentStatus);
  const [statusNote, setStatusNote] = React.useState("");
  const [courier, setCourier] = React.useState(courierName);
  const [tracking, setTracking] = React.useState(trackingNumber);
  const [notesValue, setNotesValue] = React.useState(notes);
  const [refundRef, setRefundRef] = React.useState("");

  const allowedNext = (Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).filter((s) => canTransition(currentStatus, s));

  if (readOnly) {
    return (
      <Card className="border-amber-300/60">
        <CardHeader><CardTitle>Abandoned checkout — read only</CardTitle></CardHeader>
        <CardContent className="text-sm leading-relaxed text-muted-foreground">
          This checkout was never paid, so it is not an order: no status changes, no fulfilment actions. Use the
          customer details on this page to follow up if you want the sale.
        </CardContent>
      </Card>
    );
  }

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

      {paymentMethod === "COD" && (paymentStatus === "PARTIALLY_PAID" || paymentStatus === "PENDING") && (
        <Card>
          <CardHeader><CardTitle>{paymentStatus === "PARTIALLY_PAID" ? "COD balance" : "COD collection"}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {paymentStatus === "PARTIALLY_PAID" ? (
              <p className="text-sm leading-relaxed text-muted-foreground">
                Advance {formatPaise(advancePaise ?? 0)} was paid online. When the courier hands over the rug and
                collects <strong>{formatPaise(balanceDuePaise ?? 0)}</strong>, mark it here — payment becomes PAID.
              </p>
            ) : (
              <p className="text-sm leading-relaxed text-muted-foreground">
                Legacy COD order (placed before the advance rule) — the full amount is collected at the door.
              </p>
            )}
            <Button
              className="w-full"
              disabled={busy !== null}
              onClick={() =>
                run(
                  "cod",
                  () => markCodPaid({ orderId }),
                  paymentStatus === "PARTIALLY_PAID" ? "Balance collected — order fully paid" : "Marked as paid",
                )
              }
            >
              {busy === "cod" && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {paymentStatus === "PARTIALLY_PAID" ? `Balance collected (${formatPaise(balanceDuePaise ?? 0)})` : "Mark payment collected"}
            </Button>
          </CardContent>
        </Card>
      )}

      {paymentMethod === "COD" && (paymentStatus === "PARTIALLY_PAID" || paymentStatus === "PAID") && (
        <Card className="border-destructive/40">
          <CardHeader><CardTitle>Refund advance</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Refunds are sent from YOUR UPI app (FamGateway is non-custodial — the money settled straight to your
              account). Send {formatPaise(advancePaise ?? 0)} to the customer, then record it here with the UPI
              reference. The order is cancelled and marked refunded.
            </p>
            <div className="space-y-1.5">
              <Label htmlFor={`refund-ref-${orderId}`}>UPI refund reference (optional)</Label>
              <Input
                id={`refund-ref-${orderId}`}
                value={refundRef}
                onChange={(e) => setRefundRef(e.target.value)}
                placeholder="e.g. 412345678901"
                maxLength={120}
              />
            </div>
            <Button
              variant="destructive"
              className="w-full"
              disabled={busy !== null}
              onClick={() => {
                if (!window.confirm(`Record a refund of ${formatPaise(advancePaise ?? 0)} and cancel this order?`)) return;
                void run("refund", () => refundCodAdvance({ orderId, refundReference: refundRef }), "Refund recorded and order cancelled");
              }}
            >
              {busy === "refund" && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              Record advance refund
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
