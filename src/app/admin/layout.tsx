import type { Metadata } from "next";

import { requireAdmin } from "@/lib/auth/require-admin";
import { AdminShell } from "@/components/admin/admin-shell";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Sutarya Admin" },
  robots: { index: false, follow: false },
};

// Admin pages are session-dependent — never prerender them statically.
export const dynamic = "force-dynamic";

/**
 * Admin layout — authorization layer 2 (spec Section H): every page under
 * /admin renders only after requireAdmin() passes. Non-admins get the
 * standard 404 (no hint that admin exists). Layer 1 is the middleware,
 * layer 3 is requireAdmin() inside every mutating action/route handler.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();

  return <AdminShell adminName={admin.name ?? admin.email} adminEmail={admin.email}>{children}</AdminShell>;
}
