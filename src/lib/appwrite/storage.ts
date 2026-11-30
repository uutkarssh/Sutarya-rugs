import "server-only";

import { ID, Permission, Role } from "node-appwrite";
import { InputFile } from "node-appwrite/file";

import { createAdminClient } from "@/lib/appwrite/client";

/**
 * Appwrite Storage (replaces Supabase Storage). The Appwrite free plan
 * allows a single bucket, so one bucket `files` with FILE-LEVEL security
 * holds everything:
 *   - product images  → per-file Permission.read(Role.any()) — public
 *                       view URLs for the storefront <img> tags
 *   - enquiry files   → no per-file permissions — fully private; admins
 *                       stream them through the authenticated
 *                       /api/files/enquiries/[fileId] route
 */

export const BUCKET = "files";

function requireConfig() {
  const endpoint = process.env.APPWRITE_ENDPOINT;
  const projectId = process.env.APPWRITE_PROJECT_ID;
  if (!endpoint || !projectId) {
    throw new Error("Storage is not configured on this deployment.");
  }
  return { endpoint, projectId };
}

/** Public, cacheable view URL for a product image (no auth needed). */
export function productFileViewUrl(fileId: string): string {
  const { endpoint, projectId } = requireConfig();
  return `${endpoint}/storage/buckets/${BUCKET}/files/${fileId}/view?project=${projectId}`;
}

/**
 * URL stored on enquiry attachments. Points at our admin-authenticated
 * streaming route, so the underlying file never has a public URL.
 */
export function enquiryAttachmentUrl(fileId: string): string {
  return `/api/files/enquiries/${fileId}`;
}

/** Parse "<origin>/…/files/<fileId>/view…" or "/api/files/enquiries/<id>" back to a bare file id. */
export function fileIdFromUrl(url: string): string | null {
  const m1 = /\/storage\/buckets\/files\/files\/([a-zA-Z0-9_-]+)\/view/.exec(url);
  if (m1) return m1[1];
  const m2 = /^\/api\/files\/enquiries\/([a-zA-Z0-9_-]+)$/.exec(url);
  if (m2) return m2[1];
  return null;
}

/** Upload bytes into the shared bucket under a random id. `publicRead` grants per-file public view. */
export async function uploadFile(bytes: Buffer, filename: string, publicRead: boolean): Promise<string> {
  const { storage } = createAdminClient();
  const fileId = ID.unique();
  await storage.createFile({
    bucketId: BUCKET,
    fileId,
    file: InputFile.fromBuffer(bytes, filename),
    permissions: publicRead ? [Permission.read(Role.any())] : [],
    folder: publicRead ? "products" : "enquiries",
  });
  return fileId;
}

/** Stream a private file's bytes (the admin-only route uses this). */
export async function getFileBytes(fileId: string): Promise<Uint8Array> {
  const { storage } = createAdminClient();
  const buf = await storage.getFileView({ bucketId: BUCKET, fileId });
  return new Uint8Array(buf);
}
