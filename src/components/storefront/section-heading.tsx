import { cn } from "@/lib/utils";

/** Section heading used across the home page and collection pages. */
export function SectionHeading({
  title,
  description,
  align = "left",
  as: As = "h2",
  className,
}: {
  title: string;
  description?: string;
  align?: "left" | "center";
  as?: "h1" | "h2";
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", align === "center" && "text-center", className)}>
      <As
        className={cn(
          "font-display font-medium tracking-tight",
          As === "h1" ? "text-title sm:text-display" : "text-2xl sm:text-3xl",
        )}
      >
        {title}
      </As>
      {description && (
        <p className={cn("max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base", align === "center" && "mx-auto")}>
          {description}
        </p>
      )}
    </div>
  );
}
