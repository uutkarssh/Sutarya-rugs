import type { Metadata } from "next";

import { EnquiryForm } from "@/components/storefront/enquiry-form";
import { SectionHeading } from "@/components/storefront/section-heading";

export const metadata: Metadata = {
  title: "Wholesale & B2B",
  description:
    "Bulk and B2B enquiries for handwoven rugs and handicrafts from Bhadohi — hotels, stores, studios and export partners.",
  alternates: { canonical: "/wholesale" },
};

export default function WholesalePage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 lg:py-16">
      <SectionHeading
        as="h1"
        title="Wholesale & B2B"
        description="We supply handwoven rugs and handicrafts to stores, hotels, studios and export partners. Tell us volumes, weaves and timelines — our bulk desk replies within one working day."
      />
      <div className="mt-8">
        <EnquiryForm type="WHOLESALE" withUploads submitLabel="Send B2B enquiry" />
      </div>
    </div>
  );
}
