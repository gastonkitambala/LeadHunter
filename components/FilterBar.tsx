"use client";

import { SortOption, FilterState, WebsiteStatus } from "@/types";
import { ChevronDown, Download } from "lucide-react";
import { STATUS_CONFIG } from "@/lib/websiteScorer";
import StatusMarker from "@/components/StatusMarker";
import clsx from "clsx";

type StatusKey = WebsiteStatus | "ALL";

interface FilterBarProps {
  filter: FilterState;
  onChange: (f: FilterState) => void;
  total: number;
  shown: number;
  contactedCount: number;
  onExport: () => void;
  /** Industries present in the results, most common first. */
  industries: { label: string; count: number }[];
  /** Leads per status among those matching the industry and contacted filters. */
  statusCounts?: Partial<Record<StatusKey, number>>;
}

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "worst_website", label: "Worst website first" },
  { value: "most_reviews", label: "Most reviews" },
  { value: "highest_rating", label: "Highest rating" },
  { value: "alphabetical", label: "A to Z" },
];

const STATUS_FILTERS: StatusKey[] = [
  "ALL",
  "NO_WEBSITE",
  "BROKEN",
  "OUTDATED",
  "POOR_MOBILE",
  "NEEDS_WORK",
];

function Select({
  label,
  value,
  onChange,
  active,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      className={clsx(
        "filter-select relative w-full sm:w-auto h-10 pl-3 pr-9 flex items-center gap-2 rounded-lg border cursor-pointer",
        active ? "border-line-strong bg-bg-hover" : "border-line bg-bg-raised"
      )}
    >
      <span className="text-meta text-fg-muted">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none flex-1 sm:flex-none bg-transparent text-caption text-fg focus:outline-none cursor-pointer sm:max-w-[220px] truncate"
      >
        {children}
      </select>
      <ChevronDown
        size={14}
        strokeWidth={1.75}
        aria-hidden="true"
        className="absolute right-3 top-1/2 -translate-y-1/2 text-fg-muted pointer-events-none"
      />
    </label>
  );
}

export default function FilterBar({
  filter,
  onChange,
  total,
  shown,
  contactedCount,
  onExport,
  industries,
  statusCounts,
}: FilterBarProps) {
  return (
    <div className="filter-panel rounded-2xl border border-line bg-bg-card">
      {/* Status rail: the main filter, one tap per verdict, with live counts */}
      <div
        role="group"
        aria-label="Filter by website status"
        className="filter-rail flex gap-1 overflow-x-auto px-2 border-b border-line"
      >
        {STATUS_FILTERS.map((value) => {
          const selected = filter.statusFilter === value;
          const count = statusCounts?.[value];
          return (
            <button
              key={value}
              type="button"
              onClick={() => onChange({ ...filter, statusFilter: value })}
              aria-pressed={selected}
              className={clsx(
                "rail-tab shrink-0 h-12 px-3 flex items-center gap-2 text-caption whitespace-nowrap",
                selected ? "is-on text-fg" : "text-fg-secondary"
              )}
            >
              <StatusMarker severity={value === "ALL" ? "all" : STATUS_CONFIG[value].severity} />
              {value === "ALL" ? "All leads" : STATUS_CONFIG[value].label}
              {count !== undefined && (
                <span className={clsx("font-mono text-meta", selected ? "text-fg-secondary" : "text-fg-muted")}>
                  {count.toLocaleString()}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-3 p-3">
        <Select
          label="Sort"
          value={filter.sort}
          onChange={(v) => onChange({ ...filter, sort: v as SortOption })}
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value} className="bg-bg-raised">
              {o.label}
            </option>
          ))}
        </Select>

        <Select
          label="Industry"
          value={filter.industry}
          active={filter.industry !== "ALL"}
          onChange={(v) => onChange({ ...filter, industry: v })}
        >
          <option value="ALL" className="bg-bg-raised">
            All industries
          </option>
          {industries.map((i) => (
            <option key={i.label} value={i.label} className="bg-bg-raised">
              {i.label} ({i.count.toLocaleString()})
            </option>
          ))}
        </Select>

        <button
          type="button"
          role="switch"
          aria-checked={filter.hideContacted}
          onClick={() => onChange({ ...filter, hideContacted: !filter.hideContacted })}
          className="filter-switch h-10 px-3 flex items-center gap-3 rounded-lg text-caption text-fg-secondary"
        >
          <span className={clsx("switch-track", filter.hideContacted && "is-on")} aria-hidden="true">
            <span className="switch-thumb" />
          </span>
          Hide contacted
          {contactedCount > 0 && (
            <span className="font-mono text-meta text-fg-muted">{contactedCount}</span>
          )}
        </button>

        <div className="w-full sm:w-auto sm:ml-auto flex items-center justify-between sm:justify-end gap-4">
          <p className="text-caption text-fg-secondary" aria-live="polite">
            <span className="font-mono text-fg">{shown.toLocaleString()}</span>
            {shown !== total && (
              <span className="font-mono text-fg-muted"> of {total.toLocaleString()}</span>
            )}
            {" shown"}
          </p>
          <button
            type="button"
            onClick={onExport}
            className="export-btn h-10 px-3 flex items-center gap-2 rounded-lg border border-line bg-bg-raised text-caption text-fg"
          >
            <Download size={15} strokeWidth={1.75} className="export-icon text-fg-muted" />
            Export CSV
          </button>
        </div>
      </div>
    </div>
  );
}
