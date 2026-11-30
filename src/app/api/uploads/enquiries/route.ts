import { NextResponse, type NextRequest } from "next/server";

import { enquiryAttachmentUrl, uploadFile } from "@/lib/appwrite/storage";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";

/**
 * Public upload for custom-order / wholesale attachments (spec Section I
 * and L): MIME allowlist (jpeg/png/webp), 5 MB cap, randomised file ids,
 * dedicated PRIVATE 'enquiries' bucket (files stream only through the
 * admin-authenticated /api/files/enquiries/[fileId] route). Rate limited
 * 5/min/IP.
 */
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const EXT_BY_MIME: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function POST(request: NextRequest) {
  if (!(await rateLimit("enquiry", clientIpFromHeaders(request.headers)))) {
    return NextResponse.json({ error: "Too many uploads. Please wait a minute." }, { status: 429 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file received." }, { status: 400 });
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return NextResponse.json({ error: "Only JPEG, PNG or WebP images are allowed." }, { status: 415 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Images must be 5 MB or smaller." }, { status: 413 });
  }

  try {
    const random = crypto.randomUUID().replace(/-/g, "");
    const buffer = Buffer.from(await file.arrayBuffer());
    const fileId = await uploadFile(buffer, `${random}.${EXT_BY_MIME[file.type]}`, false); // private
    // Stored value points at the admin-authenticated streaming route — the
    // underlying file never has a public URL.
    return NextResponse.json({ url: enquiryAttachmentUrl(fileId) });
  } catch (e) {
    const message = e instanceof Error && e.message.includes("not configured") ? "Storage is not configured on this deployment." : "Upload failed.";
    console.error("[enquiry-upload] failed:", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
