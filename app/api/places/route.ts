import { NextRequest, NextResponse } from "next/server";
import { suggestPlaces } from "@/lib/providers/photon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** City suggestions for the search box. Failures return an empty list: type-ahead is optional. */
export async function GET(req: NextRequest) {
  const params = new URL(req.url).searchParams;
  const q = (params.get("q") ?? "").slice(0, 100);
  const lang = params.get("lang") ?? req.headers.get("accept-language");

  try {
    const suggestions = await suggestPlaces(q, lang ?? undefined);
    return NextResponse.json(
      { suggestions },
      { headers: { "Cache-Control": "private, max-age=3600" } }
    );
  } catch (error) {
    console.warn("Place suggestions failed:", error);
    return NextResponse.json({ suggestions: [] });
  }
}
