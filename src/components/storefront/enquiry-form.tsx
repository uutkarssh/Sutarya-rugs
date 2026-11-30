"use client";

import * as React from "react";
import { Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";

import { submitEnquiry } from "@/actions/storefront/enquiries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/**
 * Shared enquiry form (custom order / wholesale / contact, spec Section I).
 * Uploads go through the validated /api/uploads/enquiries route
 * (MIME + size checked, random names). Submission is Zod-validated on the
 * server and stored as an Enquiry for the admin inbox.
 */
export function EnquiryForm({
  type,
  withSize = false,
  withUploads = false,
  submitLabel,
}: {
  type: "CUSTOM_ORDER" | "WHOLESALE" | "CONTACT";
  withSize?: boolean;
  withUploads?: boolean;
  submitLabel: string;
}) {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [desiredSize, setDesiredSize] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [attachments, setAttachments] = React.useState<string[]>([]);
  const [uploading, setUploading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files).slice(0, 5 - attachments.length)) {
        const body = new FormData();
        body.set("file", file);
        const res = await fetch("/api/uploads/enquiries", { method: "POST", body });
        const json: { url?: string; error?: string } = await res.json().catch(() => ({}));
        if (!res.ok || !json.url) {
          toast.error(json.error ?? "Upload failed");
          continue;
        }
        uploaded.push(json.url);
      }
      if (uploaded.length > 0) {
        setAttachments((prev) => [...prev, ...uploaded]);
        toast.success(`${uploaded.length} photo(s) attached`);
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const result = await submitEnquiry({
        type,
        name,
        email,
        phone,
        message,
        desiredSize: withSize ? desiredSize : "",
        attachments,
      });
      if (result.ok) {
        setDone(true);
      } else {
        setErrors(result.fieldErrors ?? {});
        toast.error(result.error);
      }
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-card border border-border/60 bg-card p-10 text-center">
        <p className="font-display text-lg font-semibold">Thank you — we received your request</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Our weavers will reply within one working day. For anything urgent, use the WhatsApp button.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-card border border-border/60 bg-card p-6" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`eq-name-${type}`}>Your name *</Label>
          <Input id={`eq-name-${type}`} value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
          {errors.name && <p className="text-xs font-medium text-destructive">{errors.name}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor={`eq-email-${type}`}>Email *</Label>
          <Input id={`eq-email-${type}`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          {errors.email && <p className="text-xs font-medium text-destructive">{errors.email}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor={`eq-phone-${type}`}>Phone (optional)</Label>
          <Input id={`eq-phone-${type}`} inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" />
          {errors.phone && <p className="text-xs font-medium text-destructive">{errors.phone}</p>}
        </div>
        {withSize && (
          <div className="space-y-2">
            <Label htmlFor={`eq-size-${type}`}>Desired size (optional)</Label>
            <Input id={`eq-size-${type}`} value={desiredSize} onChange={(e) => setDesiredSize(e.target.value)} placeholder="e.g. 6 x 9 ft, round 4 ft" maxLength={120} />
          </div>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`eq-msg-${type}`}>Tell us what you need *</Label>
        <Textarea
          id={`eq-msg-${type}`}
          rows={6}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Room, colours, material, budget, deadline — anything that helps us quote well."
          required
          maxLength={4000}
        />
        {errors.message && <p className="text-xs font-medium text-destructive">{errors.message}</p>}
      </div>

      {withUploads && (
        <div className="space-y-2">
          <Label htmlFor={`eq-files-${type}`}>Reference photos (up to 5, JPEG/PNG/WebP, 5 MB each)</Label>
          <input
            ref={fileInputRef}
            id={`eq-files-${type}`}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="sr-only"
            onChange={(e) => upload(e.target.files)}
          />
          <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={uploading || attachments.length >= 5}>
            {uploading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Upload className="size-4" aria-hidden="true" />}
            Attach photos ({attachments.length}/5)
          </Button>
          {attachments.length > 0 && (
            <ul className="space-y-1">
              {attachments.map((url) => (
                <li key={url} className="flex items-center justify-between gap-2 rounded-lg bg-secondary/50 px-3 py-1.5 text-xs">
                  <a href={url} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate underline-offset-4 hover:underline">
                    {url.split("/").pop()}
                  </a>
                  <button
                    type="button"
                    aria-label="Remove attachment"
                    onClick={() => setAttachments((prev) => prev.filter((u) => u !== url))}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={busy}>
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        {submitLabel}
      </Button>
    </form>
  );
}
