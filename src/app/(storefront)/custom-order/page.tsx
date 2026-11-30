import type { Metadata } from "next";

import { EnquiryForm } from "@/components/storefront/enquiry-form";
import { SectionHeading } from "@/components/storefront/section-heading";

export const metadata: Metadata = {
  title: "Custom rugs",
  description:
    "Request a custom-size or custom-design handwoven rug from Sutarya Rugs — our weaver families in Bhadohi make it to order.",
  alternates: { canonical: "/custom-order" },
};

export default function CustomOrderPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 lg:py-16">
      <SectionHeading
        as="h1"
        title="A rug made just for your room"
        description="Tell us the size, colours and feel you want. We quote honestly, you approve, our weavers begin — typical lead time is 4–8 weeks."
      />
      <div className="mt-8">
        <EnquiryForm type="CUSTOM_ORDER" withSize withUploads submitLabel="Request my custom rug" />
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        A custom quote is free and comes with no obligation. Photos help us understand colours best.
      </p>
    </div>
  );
}
