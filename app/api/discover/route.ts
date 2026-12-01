import { NextRequest, NextResponse } from "next/server";
import { WebsiteScore } from "@/types";
import { auditWebsite } from "@/lib/audit";
import { noWebsiteFoundScore } from "@/lib/audit/score";
import { discoverWebsite, DiscoveryInput } from "@/lib/discover";
import { pool } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BUSINESSES_PER_REQUEST = 8;
const CONCURRENCY = 4;

interface DiscoverBody {
  countryCode?: unknown;
  businesses?: unknown;
}

/**
 * Looks for websites the map data did not list, for the client's background queue.
 *
 * Body: { countryCode?, businesses: [{ name, industry?, phone?, address?, city? }] }.
 * Returns { results: [{ website?, score }] } in the same order. A found site is audited
 * straight away so the card goes from "Finding site" to its real grade in one step.
 */
export async function POST(req: NextRequest) {
  let body: DiscoverBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Expected a JSON body" }, { status: 400 });
  }

  const countryCode =
    typeof body.countryCode === "string" && /^[a-z]{2}$/i.test(body.countryCode)
      ? body.countryCode.toLowerCase()
      : undefined;

  const businesses = body.businesses;
  if (
    !Array.isArray(businesses) ||
    businesses.length === 0 ||
    businesses.length > MAX_BUSINESSES_PER_REQUEST ||
    !businesses.every(isValidBusiness)
  ) {
    return NextResponse.json(
      { error: `Send between 1 and ${MAX_BUSINESSES_PER_REQUEST} businesses with a name` },
      { status: 400 }
    );
  }

  const results = await pool(
    (businesses as DiscoveryInput[]).map((business) => async () => {
      try {
        const found = await discoverWebsite({ ...business, countryCode });
        if (!found.website) {
          return { score: noWebsiteFoundScore(found.checked) };
        }
        return { website: found.website, score: await auditWebsite(found.website) };
      } catch {
        return {
          score: {
            status: "NO_WEBSITE",
            score: 0,
            label: "No Website",
            reason: "No website in map data. The website search failed, so check by hand before pitching",
            issues: ["website search failed"],
          } satisfies WebsiteScore,
        };
      }
    }),
    CONCURRENCY
  );

  return NextResponse.json({ results });
}

function isValidBusiness(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  const b = value as Record<string, unknown>;
  const optionalString = (v: unknown) => v === undefined || (typeof v === "string" && v.length < 300);
  return (
    typeof b.name === "string" &&
    b.name.length > 0 &&
    b.name.length < 200 &&
    optionalString(b.industry) &&
    optionalString(b.phone) &&
    optionalString(b.address) &&
    optionalString(b.city)
  );
}
