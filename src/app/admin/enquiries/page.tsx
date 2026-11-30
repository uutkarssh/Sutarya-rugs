import type { Metadata } from "next";

import { db } from "@/lib/db";
import { EnquiryList } from "@/components/admin/enquiry-list";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Enquiries" };

/** Enquiry inbox (spec Section J): custom orders, wholesale, contact. */
export default async function AdminEnquiriesPage() {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const enquiries = await db.enquiry.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return <EnquiryList enquiries={enquiries} />;
}
