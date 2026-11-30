import Link from "next/link";

import { cn } from "@/lib/utils";

/** Top announcement bar (static default in Phase 1; DB-driven from Phase 6). */
export function AnnouncementBar({ text }: { text: string }) {
  return (
    <div className="bg-primary text-primary-foreground">
      <p className="mx-auto max-w-7xl px-4 py-2 text-center text-xs font-medium tracking-wide sm:text-sm">
        {text}
      </p>
    </div>
  );
}

/** A single nav pill with active state (used by desktop and tablet navs). */
export function NavPill({
  href,
  active,
  children,
  className,
}: {
  href: string;
  active?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-full px-4 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
        active ? "bg-primary text-primary-foreground" : "text-foreground/80 hover:bg-secondary hover:text-foreground",
        className,
      )}
    >
      {children}
    </Link>
  );
}
