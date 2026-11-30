import type { Metadata } from "next";
import { Query } from "node-appwrite";

import { listRows, T } from "@/lib/appwrite/tables";
import { mapEnquiry } from "@/lib/appwrite/models";
import { EnquiryList } from "@/components/admin/enquiry-list";
import { requireAdmin } from "@/lib/auth/require-admin";

export const metadata: Metadata = { title: "Enquiries" };

/** Enquiry inbox (spec Section J): custom orders, wholesale, contact. */
export default async function AdminEnquiriesPage() {
  // Page-level admin guard: Next renders layout and page in parallel, so
  // the layout's notFound() alone cannot stop this component's queries
  // from streaming into the response (defense in depth, spec Section H).
  await requireAdmin();

  const enquiries = (
    await listRows(T.enquiries, [Query.orderDesc("$createdAt"), Query.limit(200)], { all: false })
  ).map(mapEnquiry);

  return <EnquiryList enquiries={enquiries} />;
}
