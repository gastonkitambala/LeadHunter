import { NextRequest, NextResponse } from "next/server";
import { WebsiteScore } from "@/types";
import { auditWebsite } from "@/lib/audit";
import { searchForWebsite, webSearchStatus } from "@/lib/discover/webSearch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET: whether web search is configured, and how many searches are left this month. */
export async function GET() {
  return NextResponse.json(webSearchStatus());
}

/**
 * POST { name, industry?, phone?, address?, city? }: searches the web for one lead's
 * website. Spends one search from the monthly free allowance. A verified find is
 * audited right away so the card shows its real grade.
 */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Expected a JSON body" }, { status: 400 });
  }

  const str = (v: unknown) => (typeof v === "string" && v.length < 300 ? v : undefined);
  const name = str(body.name)?.trim();
  if (!name) {
    return NextResponse.json({ error: "A business name is required" }, { status: 400 });
  }

  const outcome = await searchForWebsite({
    name,
    industry: str(body.industry),
    phone: str(body.phone),
    address: str(body.address),
    city: str(body.city),
  });

  switch (outcome.status) {
    case "found":
      return NextResponse.json({
        website: outcome.website,
        score: await auditWebsite(outcome.website),
        remaining: outcome.remaining,
      });
    case "not-found":
      return NextResponse.json({ score: searchedNotFoundScore(), remaining: outcome.remaining });
    case "limit-reached":
      return NextResponse.json(
        { error: "This month's free web searches are used up. They reset on the 1st.", remaining: 0 },
        { status: 429 }
      );
    case "not-configured":
      return NextResponse.json(
        { error: "Web search is not set up. Add a free TAVILY_API_KEY to .env.local" },
        { status: 501 }
      );
    case "error":
      return NextResponse.json({ error: outcome.message }, { status: 502 });
  }
}

function searchedNotFoundScore(): WebsiteScore {
  return {
    status: "NO_WEBSITE",
    score: 0,
    label: "No Website",
    reason: "Not in map data, not at any likely domain, and no matching site in a web search. Very likely has no website",
    issues: ["no website found", "web searched"],
  };
}
