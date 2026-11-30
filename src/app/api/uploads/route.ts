import { NextResponse, type NextRequest } from "next/server";

import { requireAdmin } from "@/lib/auth/require-admin";
import { productFileViewUrl, uploadFile } from "@/lib/appwrite/storage";

/**
 * Admin-only image upload (spec Section L):
 *   - requireAdmin() inside the handler (layer 3 — never rely on UI hiding)
 *   - allowed MIME: jpeg, png, webp
 *   - max 5 MB
 *   - randomised file ids, dedicated public-read bucket
 */
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const EXT_BY_MIME: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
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
    // Random file id — never trust or echo the client filename.
    const random = crypto.randomUUID().replace(/-/g, "");
    const buffer = Buffer.from(await file.arrayBuffer());
    const fileId = await uploadFile(buffer, `${random}.${EXT_BY_MIME[file.type]}`, true); // public read
    return NextResponse.json({ url: productFileViewUrl(fileId) });
  } catch (e) {
    // Env missing or storage unreachable — clear message, no internals leaked.
    const message = e instanceof Error && e.message.includes("not configured") ? "Storage is not configured on this deployment." : "Upload failed.";
    console.error("[uploads] failed:", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
