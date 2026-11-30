"use client";

import * as React from "react";
import Image from "next/image";

import { cn } from "@/lib/utils";

/**
 * Product image gallery (spec Section E): thumbnails + swipe on mobile
 * (scroll-snap strip), tap-to-select on all sizes. No autoplay carousel.
 */
export function ProductGallery({
  images,
  productName,
}: {
  images: { url: string; alt: string }[];
  productName: string;
}) {
  const [active, setActive] = React.useState(0);
  const current = images[active] ?? images[0];

  return (
    <div className="space-y-3">
      <div className="image-panel relative aspect-square overflow-hidden rounded-card border border-border/60">
        <Image
          key={current.url}
          src={current.url}
          alt={current.alt}
          fill
          priority
          sizes="(max-width: 1023px) 100vw, 50vw"
          className="animate-in fade-in-200 object-cover duration-200"
        />
      </div>

      {images.length > 1 && (
        <div
          className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:thin] snap-x snap-mandatory"
          role="tablist"
          aria-label={`${productName} images`}
        >
          {images.map((img, i) => (
            <button
              key={img.url}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-label={`Show image ${i + 1} of ${productName}`}
              onClick={() => setActive(i)}
              className="image-panel relative size-20 shrink-0 snap-start overflow-hidden rounded-lg border transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring/60 sm:size-24"
            >
              <Image src={img.url} alt="" fill sizes="96px" className="object-cover" />
              <span
                className={cn(
                  "absolute inset-0 rounded-lg ring-2 ring-inset transition-colors",
                  i === active ? "ring-primary" : "ring-transparent hover:ring-border",
                )}
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
