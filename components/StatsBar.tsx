"use client";

import { Business } from "@/types";
import StatusMarker from "@/components/StatusMarker";
import type { Severity } from "@/lib/websiteScorer";

interface StatsBarProps {
  businesses: Business[];
  /** Leads not yet queued for a website check. */
  notChecked: number;
}

interface Stat {
  label: string;
  value: string;
  sub?: string;
  marker?: Severity;
}

export default function StatsBar({ businesses, notChecked }: StatsBarProps) {
  if (businesses.length === 0) return null;

  const count = (s: Business["websiteScore"]["status"]) =>
    businesses.filter((b) => b.websiteScore.status === s).length;

  const total = businesses.length;
  const hot = count("NO_WEBSITE") + count("BROKEN");
  const contacted = businesses.filter((b) => b.contacted).length;
  const pending = count("PENDING");
  const checking = pending - notChecked;
  const checked = total - pending;
  const progress = [
    checking > 0 && `${checking} checking`,
    notChecked > 0 && `${notChecked.toLocaleString()} not checked`,
  ].filter(Boolean);

  const stats: Stat[] = [
    {
      label: "Leads found",
      value: total.toLocaleString(),
      sub: progress.length > 0 ? progress.join(" · ") : undefined,
    },
    {
      label: "No website or broken",
      value: hot.toLocaleString(),
      sub: checked > 0 ? `${Math.round((hot / checked) * 100)}% of checked` : undefined,
      marker: "high",
    },
    {
      label: "Not mobile-friendly",
      value: String(count("POOR_MOBILE")),
      marker: "mid",
    },
    // OpenStreetMap carries no ratings, so this tile adapts to what we actually have
    // rather than averaging a column of undefined down to 0.0.
    ratingOrOutdatedStat(businesses, count("OUTDATED")),
    { label: "Contacted", value: `${contacted} of ${total.toLocaleString()}` },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {stats.map((s) => (
        <div key={s.label} className="bg-bg-card border border-line rounded-xl p-4">
          <div className="flex items-center gap-2 text-caption text-fg-secondary">
            {s.marker && <StatusMarker severity={s.marker} />}
            <span className="truncate">{s.label}</span>
          </div>
          <div className="mt-3 text-[28px] leading-none font-medium text-fg tabular-nums">
            {s.value}
          </div>
          <div className="mt-2 h-4 text-meta font-mono text-fg-muted">{s.sub}</div>
        </div>
      ))}
    </div>
  );
}

function ratingOrOutdatedStat(businesses: Business[], outdated: number): Stat {
  const rated = businesses.filter((b) => typeof b.rating === "number");

  if (rated.length === 0) {
    return { label: "Outdated sites", value: String(outdated), marker: "mid" };
  }

  const average =
    rated.reduce((total, b) => total + (b.rating ?? 0), 0) / rated.length;

  return {
    label: "Average rating",
    value: average.toFixed(1),
    sub: `${rated.length} rated`,
  };
}
