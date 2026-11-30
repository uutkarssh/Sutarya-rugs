import Image from "next/image";
import Link from "next/link";

import type { CollectionGroup } from "@/lib/constants";

/** Collection tile used on the home page and /collections. */
export function CollectionTile({
  collection,
  imageUrl,
  priority = false,
}: {
  collection: {
    name: string;
    slug: string;
    group: CollectionGroup;
    description?: string | null;
    sortOrder?: number;
  };
  imageUrl?: string;
  priority?: boolean;
}) {
  const src = imageUrl ?? `/samples/collection-${collection.slug}.png`;
  return (
    <Link
      href={`/collections/${collection.slug}`}
      className="group block rounded-card outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2"
      aria-label={`Shop ${collection.name}`}
    >
      <div className="image-panel relative aspect-square overflow-hidden rounded-card border border-border/60 card-lift">
        <Image
          src={src}
          alt={`Sample tile — ${collection.name} collection`}
          fill
          sizes="(max-width: 767px) 50vw, (max-width: 1023px) 33vw, 25vw"
          priority={priority}
          className="object-cover"
        />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-ink/70 to-transparent p-4 pt-10">
          <h3 className="font-display text-sm font-semibold text-primary-foreground sm:text-base">{collection.name}</h3>
          <span className="text-[10px] font-medium uppercase tracking-wider text-primary-foreground/80">
            {collection.group === "RUGS" ? "Rugs" : "Crafts"}
          </span>
        </div>
      </div>
    </Link>
  );
}
