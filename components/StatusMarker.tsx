import clsx from "clsx";
import type { Severity } from "@/lib/websiteScorer";

/**
 * The map-legend key used for status everywhere: a filled red square for hot leads,
 * a filled grey square for mid, a hollow square for low, and a dashed outline for a
 * site whose audit has not come back yet. Severity reads by shape and fill, so the
 * screen never needs six status hues. The map draws the same key (see LeadMap).
 */
export default function StatusMarker({
  severity,
  className,
}: {
  severity: Severity | "all";
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={clsx(
        "inline-block w-2 h-2 rounded-[2px] flex-shrink-0",
        severity === "high" && "bg-negative",
        severity === "mid" && "bg-fg-secondary",
        severity === "low" && "border-[1.5px] border-fg-muted",
        severity === "pending" && "border border-dashed border-fg-muted",
        severity === "all" && "bg-fg-muted/40",
        className
      )}
    />
  );
}
