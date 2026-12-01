import { NextRequest, NextResponse } from "next/server";
import { auditMany } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Small batches keep each response quick and let the UI fill in steadily. */
const MAX_URLS_PER_REQUEST = 12;

/**
 * Audits a batch of websites for the client's background audit queue.
 *
 * Body: { urls: string[] }. Returns { scores } in the same order. `fetchSite` refuses
 * private and loopback addresses, so this cannot be used to probe the local network.
 */
export async function POST(req: NextRequest) {
  let urls: unknown;
  try {
    ({ urls } = await req.json());
  } catch {
    return NextResponse.json({ error: "Expected a JSON body" }, { status: 400 });
  }

  if (
    !Array.isArray(urls) ||
    urls.length === 0 ||
    urls.length > MAX_URLS_PER_REQUEST ||
    !urls.every((url) => typeof url === "string" && url.length < 2048)
  ) {
    return NextResponse.json(
      { error: `Send between 1 and ${MAX_URLS_PER_REQUEST} URLs` },
      { status: 400 }
    );
  }

  const scores = await auditMany(urls as string[]);
  return NextResponse.json({ scores });
}
