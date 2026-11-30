import { NextResponse, type NextRequest } from "next/server";

import { requireAdmin } from "@/lib/auth/require-admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

/**
 * Admin-only image upload (spec Section L):
 *   - requireAdmin() inside the handler (layer 3 — never rely on UI hiding)
 *   - allowed MIME: jpeg, png, webp
 *   - max 5 MB
 *   - randomised file names, dedicated bucket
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
  const bucket = String(form.get("bucket") ?? "products");
  if (bucket !== "products") {
    return NextResponse.json({ error: "This route only accepts product images." }, { status: 400 });
  }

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
    const supabase = getSupabaseAdmin();
    // Random file name — never trust or echo the client filename.
    const random = crypto.randomUUID().replace(/-/g, "");
    const path = `products/${new Date().getFullYear()}/${random}.${EXT_BY_MIME[file.type]}`;

    const buffer = Buffer.from(await file.arrayBuffer());
    const { error } = await supabase.storage.from("products").upload(path, buffer, {
      contentType: file.type,
      upsert: false,
    });
    if (error) {
      console.error("[uploads] storage error:", error.message);
      return NextResponse.json({ error: "Storage upload failed." }, { status: 502 });
    }

    const { data } = supabase.storage.from("products").getPublicUrl(path);
    return NextResponse.json({ url: data.publicUrl });
  } catch (e) {
    // Env missing or storage unreachable — clear message, no internals leaked.
    const message = e instanceof Error && e.message.includes("environment variable") ? "Storage is not configured on this deployment." : "Upload failed.";
    console.error("[uploads] failed:", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
