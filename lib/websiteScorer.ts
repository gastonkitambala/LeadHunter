import { WebsiteStatus } from "@/types";

/**
 * Presentation config for each website status.
 *
 * The scoring logic that produces these statuses lives in `lib/audit/score.ts`. This
 * file is purely how they look, and `priority` is what "worst website first" sorts on.
 *
 * Six statuses collapse into three severities, drawn as a map-legend marker rather
 * than six competing hues: high (no site or broken), mid (outdated or poor mobile)
 * and low (needs work or decent).
 */
export type Severity = "high" | "mid" | "low" | "pending";

export const STATUS_CONFIG: Record<
  WebsiteStatus,
  { severity: Severity; label: string; lead: string; priority: number }
> = {
  NO_WEBSITE: { severity: "high", label: "No website", lead: "Hot lead", priority: 0 },
  BROKEN: { severity: "high", label: "Broken", lead: "Hot lead", priority: 1 },
  OUTDATED: { severity: "mid", label: "Outdated", lead: "Strong lead", priority: 2 },
  POOR_MOBILE: { severity: "mid", label: "Poor mobile", lead: "Good lead", priority: 3 },
  NEEDS_WORK: { severity: "low", label: "Needs work", lead: "Warm lead", priority: 4 },
  DECENT: { severity: "low", label: "Decent", lead: "Soft lead", priority: 5 },
  PENDING: { severity: "pending", label: "Checking site", lead: "Checking", priority: 6 },
  CHAIN: { severity: "low", label: "Chain location", lead: "Not a lead", priority: 7 },
};
export { noWebsiteScore, socialOnlyScore, scoreAudit } from "@/lib/audit/score";
