import type { Metadata } from "next";

import { db } from "@/lib/db";
import { EnquiryList } from "@/components/admin/enquiry-list";

export const metadata: Metadata = { title: "Enquiries" };

/** Enquiry inbox (spec Section J): custom orders, wholesale, contact. */
export default async function AdminEnquiriesPage() {
  const enquiries = await db.enquiry.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return <EnquiryList enquiries={enquiries} />;
}
