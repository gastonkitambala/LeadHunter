"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import {
  Phone,
  Globe,
  MapPin,
  Clock,
  Map as MapIcon,
  PenLine,
  Check,
  ChevronDown,
  Search,
  LoaderCircle,
} from "lucide-react";
import { Business } from "@/types";
import { STATUS_CONFIG } from "@/lib/websiteScorer";
import { isOpenNow } from "@/lib/osm/openingHours";
import PitchModal from "@/components/PitchModal";
import StatusMarker from "@/components/StatusMarker";
import clsx from "clsx";

interface BusinessCardProps {
  business: Business;
  onToggleContacted: (id: string) => void;
  selected?: boolean;
  onSelect?: (id: string) => void;
  /** Free web searches left this month; undefined when web search is not set up. */
  webSearchesLeft?: number;
  /** Resolves to an error message, or null once the lead has been updated. */
  onSearchWebsite?: (business: Business) => Promise<string | null>;
}

const ICON = { size: 16, strokeWidth: 1.5 } as const;

/**
 * The audit measures load time directly; demo records predate it and carry a
 * PageSpeed number instead. Show whichever the record actually has.
 */
function formatAuditMetric(business: Business): string {
  const { loadMs, mobileScore } = business.websiteScore;
  if (loadMs !== undefined) {
    return loadMs >= 1000
      ? `${(loadMs / 1000).toFixed(1)}s load`
      : `${Math.round(loadMs)}ms load`;
  }
  if (mobileScore !== undefined) return `Mobile ${mobileScore}/100`;
  return "";
}

const SCALE_STEPS = 10;

export default function BusinessCard({
  business,
  onToggleContacted,
  selected = false,
  onSelect,
  webSearchesLeft,
  onSearchWebsite,
}: BusinessCardProps) {
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [showPitch, setShowPitch] = useState(false);
  const [showHours, setShowHours] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [openNow, setOpenNow] = useState<boolean | undefined>(undefined);

  // Resolved after mount, not during render: open/closed depends on the viewer's
  // clock, and the server's answer would differ and trip a hydration mismatch.
  useEffect(() => {
    setOpenNow(business.hours?.open_now ?? isOpenNow(business.hours));
  }, [business.hours]);

  const status = STATUS_CONFIG[business.websiteScore.status];
  const metric = formatAuditMetric(business);
  const pending = status.severity === "pending";

  // Offered only once the free domain check has come up empty, and not after a search.
  const issues = business.websiteScore.issues ?? [];
  const canSearchWeb =
    !business.website &&
    issues.includes("no website found") &&
    !issues.includes("web searched") &&
    webSearchesLeft !== undefined &&
    onSearchWebsite !== undefined;

  const runWebSearch = async () => {
    if (!onSearchWebsite) return;
    setSearching(true);
    setSearchError(null);
    setSearchError(await onSearchWebsite(business));
    setSearching(false);
  };

  // Lower audit score = weaker site = stronger lead.
  const leadStrength = Math.max(0, 100 - business.websiteScore.score);
  const filledSteps = Math.round((leadStrength / 100) * SCALE_STEPS);

  return (
    <>
      <article
        id={`lead-${business.id}`}
        onClick={(e) => {
          // Interactive children handle their own clicks.
          if ((e.target as HTMLElement).closest("a, button")) return;
          onSelect?.(business.id);
        }}
        className={clsx(
          "flex flex-col bg-bg-card border rounded-xl overflow-hidden scroll-mt-24",
          "transition-[border-color,opacity] duration-150 ease-out",
          selected ? "border-accent/70" : "border-line hover:border-line-strong",
          onSelect && "cursor-pointer",
          business.contacted && !selected && "opacity-60 hover:opacity-90"
        )}
      >
        {business.photoUrl && !imgError && (
          <div className="relative h-32 bg-bg-raised">
            <Image
              src={business.photoUrl}
              alt={business.name}
              fill
              className="object-cover"
              onError={() => setImgError(true)}
              unoptimized
            />
          </div>
        )}

        <div className="flex flex-col flex-1 p-4 gap-4">
          {/* Name and meta */}
          <header>
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-[15px] leading-5 font-medium text-fg truncate">
                {business.name}
              </h3>
              {business.contacted && (
                <span className="text-meta text-fg-muted flex-shrink-0">Contacted</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 mt-1 text-meta font-mono text-fg-muted">
              <span className="text-fg-secondary">{business.industry}</span>
              {(business.rating !== undefined || openNow !== undefined) && <span>·</span>}
              {business.rating !== undefined && (
                <>
                  <span>
                    <span className="text-fg-secondary">{business.rating.toFixed(1)}</span>
                    {business.reviewCount !== undefined &&
                      ` · ${business.reviewCount.toLocaleString()} reviews`}
                  </span>
                </>
              )}
              {business.rating !== undefined && openNow !== undefined && <span>·</span>}
              {openNow !== undefined && (
                <span className={openNow ? "text-positive" : undefined}>
                  {openNow ? "Open now" : "Closed"}
                </span>
              )}
            </div>
          </header>

          {/* Contact details */}
          <div className="space-y-2 text-caption">
            {business.address && (
              <div className="flex items-start gap-2">
                <MapPin {...ICON} className="text-fg-muted mt-0.5 flex-shrink-0" />
                <span className="text-fg-secondary line-clamp-2">{business.address}</span>
              </div>
            )}
            {business.phone && (
              <div className="flex items-center gap-2">
                <Phone {...ICON} className="text-fg-muted flex-shrink-0" />
                <span>
                  <a
                    href={`tel:${business.phone}`}
                    className="font-mono text-fg-secondary hover:text-fg underline-offset-4 hover:underline"
                  >
                    {business.phone}
                  </a>
                </span>
              </div>
            )}
            <div className="flex items-center gap-2 min-w-0">
              <Globe {...ICON} className="text-fg-muted flex-shrink-0" />
              <span className="min-w-0 truncate">
                {business.website ? (
                  <a
                    href={business.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-fg-secondary hover:text-fg underline-offset-4 hover:underline"
                  >
                    {business.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                  </a>
                ) : pending ? (
                  <span className="text-fg-muted">Not in map data · looking for a site…</span>
                ) : (
                  <span className="text-fg-muted">No website found</span>
                )}
                {business.websiteDiscovered && (
                  <span
                    className="ml-2 text-meta text-fg-muted"
                    title="Not listed in map data. Found at a domain matching this business, verified by its name and address or phone number"
                  >
                    · found &amp; verified
                  </span>
                )}
              </span>
            </div>
          </div>

          {/* Audit readout */}
          <section
            aria-label="Website audit"
            className="bg-bg-base border border-line rounded-lg p-3 space-y-2"
          >
            <div className="flex items-center gap-2">
              <StatusMarker severity={status.severity} />
              <span className="text-caption font-medium text-fg">{status.label}</span>
              {metric && (
                <span className="ml-auto text-meta font-mono text-fg-muted">{metric}</span>
              )}
            </div>
            <p className="text-caption text-fg-secondary">{business.websiteScore.reason}</p>
            {canSearchWeb && (
              <div className="flex items-center gap-3 pt-1">
                <button
                  onClick={runWebSearch}
                  disabled={searching || webSearchesLeft === 0}
                  className={clsx(
                    "h-8 px-3 flex items-center gap-2 rounded-lg",
                    "text-caption text-fg-secondary bg-bg-raised border border-line",
                    "hover:text-fg hover:border-line-strong transition-colors duration-150 ease-out",
                    "disabled:opacity-50 disabled:pointer-events-none"
                  )}
                >
                  {searching ? (
                    <LoaderCircle {...ICON} className="animate-spin" />
                  ) : (
                    <Search {...ICON} />
                  )}
                  {searching ? "Searching the web…" : "Search the web"}
                </button>
                <span className="text-meta font-mono text-fg-muted">
                  {webSearchesLeft === 0 ? "none left this month" : `${webSearchesLeft} free left`}
                </span>
              </div>
            )}
            {searchError && <p className="text-meta text-negative">{searchError}</p>}
            {!pending && (
            <div className="flex items-center gap-3 pt-1">
              <div
                className="flex flex-1 gap-[3px]"
                role="meter"
                aria-label="Lead strength"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={leadStrength}
              >
                {Array.from({ length: SCALE_STEPS }).map((_, i) => (
                  <span
                    key={i}
                    className={clsx(
                      "h-2 flex-1 rounded-[1px]",
                      i < filledSteps
                        ? status.severity === "high"
                          ? "bg-negative"
                          : status.severity === "mid"
                          ? "bg-fg-secondary"
                          : "bg-fg-muted/60"
                        : "bg-fg/[0.06]"
                    )}
                  />
                ))}
              </div>
              <span className="text-meta font-mono text-fg-muted whitespace-nowrap">
                {status.lead}
              </span>
            </div>
            )}
          </section>

          {/* Hours we could not parse are still worth showing verbatim. */}
          {!business.hours?.weekday_text && business.rawHours && (
            <div className="flex items-start gap-2 text-meta font-mono text-fg-muted">
              <Clock {...ICON} className="flex-shrink-0" />
              <span>{business.rawHours}</span>
            </div>
          )}

          {business.hours?.weekday_text && (
            <div>
              <button
                onClick={() => setShowHours((v) => !v)}
                aria-expanded={showHours}
                className="flex items-center gap-2 text-caption text-fg-muted hover:text-fg transition-colors duration-150 ease-out"
              >
                <Clock {...ICON} />
                Hours
                <ChevronDown
                  {...ICON}
                  className={clsx(
                    "transition-transform duration-150 ease-out",
                    showHours && "rotate-180"
                  )}
                />
              </button>
              {showHours && (
                <ul className="mt-2 bg-bg-base border border-line rounded-lg p-3 space-y-1 animate-fade">
                  {business.hours.weekday_text.map((line, i) => (
                    <li key={i} className="text-meta font-mono text-fg-secondary">
                      {line}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 mt-auto">
            <button
              onClick={() => setShowPitch(true)}
              className={clsx(
                "flex-1 h-9 flex items-center justify-center gap-2 rounded-lg",
                "text-caption font-medium bg-fg text-bg-base shadow-button",
                "hover:bg-white active:scale-[0.98]",
                "transition-[background-color,transform] duration-150 ease-out"
              )}
            >
              <PenLine {...ICON} />
              Write pitch
            </button>

            <a
              href={business.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={clsx(
                "h-9 px-3 flex items-center gap-2 rounded-lg",
                "text-caption text-fg-secondary bg-bg-raised border border-line",
                "hover:text-fg hover:border-line-strong transition-colors duration-150 ease-out"
              )}
            >
              <MapIcon {...ICON} />
              Map
            </a>

            <button
              onClick={() => onToggleContacted(business.id)}
              aria-pressed={business.contacted}
              aria-label={business.contacted ? "Mark as not contacted" : "Mark as contacted"}
              title={business.contacted ? "Mark as not contacted" : "Mark as contacted"}
              className={clsx(
                "h-9 w-9 flex items-center justify-center rounded-lg border",
                "transition-colors duration-150 ease-out",
                business.contacted
                  ? "bg-bg-hover border-line-strong text-fg shadow-highlight"
                  : "bg-bg-raised border-line text-fg-muted hover:text-fg hover:border-line-strong"
              )}
            >
              <Check {...ICON} />
            </button>
          </div>
        </div>
      </article>

      {showPitch && (
        <PitchModal business={business} onClose={() => setShowPitch(false)} />
      )}
    </>
  );
}
