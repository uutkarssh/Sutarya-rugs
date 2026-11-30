import type { Metadata } from "next";

import { CollectionTile } from "@/components/storefront/collection-tile";
import { SectionHeading } from "@/components/storefront/section-heading";
import { getCollections } from "@/lib/catalog-data";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "All Collections",
    description:
      "Browse all Sutarya Rugs collections — handwoven rugs, wool rugs, jute, kilims, kids' rugs and handicrafts from Bhadohi.",
    alternates: { canonical: "/collections" },
  };
}

export default async function CollectionsPage() {
  const collections = await getCollections();
  const rugs = collections.filter((c) => c.group === "RUGS");
  const crafts = collections.filter((c) => c.group === "HANDICRAFTS");

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
      <SectionHeading
        as="h1"
        title="All collections"
        description="Collections of handwoven rugs and handicrafts, each made by weaver families in and around Bhadohi."
      />

      <section aria-label="Rug collections" className="mt-10">
        <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Rugs</h2>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {rugs.map((c, i) => (
            <CollectionTile key={c.slug} collection={c} imageUrl={c.imageUrl ?? undefined} priority={i < 2} />
          ))}
        </div>
      </section>

      <section aria-label="Handicraft collections" className="mt-12">
        <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Handicrafts</h2>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {crafts.map((c) => (
            <CollectionTile key={c.slug} collection={c} imageUrl={c.imageUrl ?? undefined} />
          ))}
        </div>
      </section>
    </div>
  );
}
