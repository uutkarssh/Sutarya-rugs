"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";

import { setEnquiryStatus } from "@/actions/admin/moderation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type EnquiryRow = {
  id: string;
  type: "CUSTOM_ORDER" | "WHOLESALE" | "CONTACT";
  name: string;
  email: string;
  phone: string | null;
  message: string;
  desiredSize: string | null;
  attachments: string[];
  status: "NEW" | "IN_PROGRESS" | "CLOSED";
  createdAt: Date;
};

const TYPE_LABELS: Record<EnquiryRow["type"], string> = {
  CUSTOM_ORDER: "Custom order",
  WHOLESALE: "Wholesale",
  CONTACT: "Contact",
};

export function EnquiryList({ enquiries }: { enquiries: EnquiryRow[] }) {
  const router = useRouter();
  const [filter, setFilter] = React.useState<string>("all");
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const visible = enquiries.filter((e) => filter === "all" || e.type === filter);

  async function setStatus(id: string, status: string) {
    setBusyId(id);
    try {
      const result = await setEnquiryStatus({ enquiryId: id, status });
      if (result.ok) {
        toast.success("Enquiry updated");
        router.refresh();
      } else {
        toast.error(result.error ?? "Failed");
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Enquiries</h1>
          <p className="text-sm text-muted-foreground">{enquiries.length} enquiries · custom orders, wholesale and contact form</p>
        </div>
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-44" aria-label="Filter by type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="CUSTOM_ORDER">Custom orders</SelectItem>
            <SelectItem value="WHOLESALE">Wholesale</SelectItem>
            <SelectItem value="CONTACT">Contact</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-card border border-dashed border-sand-deep bg-card p-10 text-center text-sm text-muted-foreground">
          No enquiries yet.
        </p>
      ) : (
        <ul className="space-y-4">
          {visible.map((enquiry) => (
            <li key={enquiry.id}>
              <Card>
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={enquiry.type === "WHOLESALE" ? "terracotta" : "secondary"}>{TYPE_LABELS[enquiry.type]}</Badge>
                    <Badge variant={enquiry.status === "NEW" ? "warning" : enquiry.status === "CLOSED" ? "secondary" : "success"}>
                      {enquiry.status.replace("_", " ")}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {new Date(enquiry.createdAt).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div>
                    <p className="font-medium">{enquiry.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {enquiry.email}{enquiry.phone ? ` · ${enquiry.phone}` : ""}
                    </p>
                    {enquiry.desiredSize && (
                      <p className="text-sm"><span className="text-muted-foreground">Desired size: </span>{enquiry.desiredSize}</p>
                    )}
                  </div>
                  <p className="whitespace-pre-line rounded-lg bg-secondary/50 p-3 text-sm">{enquiry.message}</p>
                  {enquiry.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {enquiry.attachments.map((url) => (
                        <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-terracotta underline-offset-4 hover:underline">
                          attachment ↗
                        </a>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button asChild variant="outline" size="sm">
                      <a href={`mailto:${enquiry.email}?subject=${encodeURIComponent("Your enquiry — Sutarya Rugs")}`}>
                        Reply by email
                      </a>
                    </Button>
                    {enquiry.phone && (
                      <Button asChild variant="outline" size="sm">
                        <a href={`https://wa.me/91${enquiry.phone.replace(/^91/, "")}`} target="_blank" rel="noopener noreferrer">
                          <MessageCircle className="size-4" aria-hidden="true" /> WhatsApp
                        </a>
                      </Button>
                    )}
                    <div className="ml-auto flex items-center gap-2">
                      {busyId === enquiry.id && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden="true" />}
                      <Select value={enquiry.status} onValueChange={(v) => setStatus(enquiry.id, v)}>
                        <SelectTrigger className="h-9 w-36" aria-label={`Status for enquiry from ${enquiry.name}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="NEW">New</SelectItem>
                          <SelectItem value="IN_PROGRESS">In progress</SelectItem>
                          <SelectItem value="CLOSED">Closed</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
