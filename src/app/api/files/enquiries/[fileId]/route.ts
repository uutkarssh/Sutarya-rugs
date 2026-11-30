import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/auth/require-admin";
import { fileIdFromUrl, getFileBytes } from "@/lib/appwrite/storage";

/**
 * GET /api/files/enquiries/[fileId] — streams a private enquiry attachment
 * to a signed-in ADMIN only. The 'enquiries' bucket has no public access;
 * this route is the only way to view an attachment, and it checks
 * requireAdmin() (layer 3) before reading a single byte.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ fileId: string }> }) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { fileId: rawId } = await params;
  // Accept either a bare file id or a stored attachment URL.
  const fileId = fileIdFromUrl(rawId) ?? (/^[a-zA-Z0-9_-]{1,64}$/.test(rawId) ? rawId : null);
  if (!fileId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const bytes = await getFileBytes(fileId);
    return new NextResponse(bytes as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg", // uploads are restricted to jpeg/png/webp; browsers sniff fine
        "Cache-Control": "private, max-age=300",
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
