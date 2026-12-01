import { NextRequest, NextResponse } from "next/server";
import { Business, WebsiteScore } from "@/types";
import { detectSocialPlatform, pendingScore, socialOnlyScore, unverifiedScore } from "@/lib/audit/score";
import { placeToBusiness } from "@/lib/osm/toBusiness";
import { geocodeCity, GeocodeError } from "@/lib/providers/nominatim";
import { searchOverpass, OverpassError } from "@/lib/providers/overpass";
import { GeoapifyError, isGeoapifyEnabled, searchGeoapify } from "@/lib/providers/geoapify";
import { GeoArea, RawPlace } from "@/lib/providers/types";
import { webSearchStatus } from "@/lib/discover/webSearch";
import { fetchBrandWebsites, markChains } from "@/lib/chains";
import { chainScore } from "@/lib/audit/score";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// A whole-city Overpass query can take two minutes when Geoapify is not configured.
export const maxDuration = 300;

/**
 * Finds every business of a known industry in a city.
 *
 * Websites are not audited here. Auditing thousands of sites would hold the response
 * for many minutes, so sites come back PENDING and the client audits them in batches
 * through /api/audit while the user is already browsing the map and list. Businesses
 * with no website or only a social profile are scored right away, since that needs no
 * network call, and they are the strongest leads anyway.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const city = searchParams.get("city")?.trim() ?? "";
  const mock = searchParams.get("mock") === "true";

  if (mock) {
    const { MOCK_BUSINESSES } = await import("@/lib/mockData");
    await new Promise((resolve) => setTimeout(resolve, 600));
    return NextResponse.json({ businesses: MOCK_BUSINESSES, source: "mock" });
  }

  if (!city) {
    return NextResponse.json({ error: "Enter a city to search" }, { status: 400 });
  }

  try {
    const area = await geocodeCity(city);
    const { places, source } = await findPlaces(area);

    const classified = markChains(places.filter((place) => place.industry));
    const brands = await fetchBrandWebsites(
      classified.map((place) => place.brand?.wikidata).filter((id): id is string => Boolean(id))
    );

    const businesses = classified.map((place) => {
      if (!place.brand) {
        return placeToBusiness(place, { city, websiteScore: initialScore(place) });
      }
      // Chain locations: the brand runs the website, so they are not website leads.
      const info = place.brand.wikidata ? brands.get(place.brand.wikidata) : undefined;
      const brandName = info?.label ?? place.brand.name ?? place.name;
      const website = place.website ?? info?.website;
      return {
        ...placeToBusiness({ ...place, website }, { city, websiteScore: chainScore(brandName, website) }),
        chain: brandName,
      };
    });

    return NextResponse.json({
      businesses,
      source,
      area: area.displayName,
      center: { lat: area.lat, lng: area.lng },
      countryCode: area.countryCode,
      webSearch: webSearchStatus(),
      bbox: area.bbox,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

async function findPlaces(area: GeoArea): Promise<{ places: RawPlace[]; source: string }> {
  if (isGeoapifyEnabled()) {
    try {
      return { places: await searchGeoapify(area), source: "geoapify" };
    } catch (error) {
      // A bad key or an exhausted quota should not take search down with it.
      console.warn("Geoapify failed, falling back to Overpass:", error);
    }
  }
  return { places: await searchOverpass(area), source: "osm" };
}

function initialScore(place: RawPlace): WebsiteScore {
  // Most small businesses with a site have no website tag in OSM. Missing data is not
  // evidence of absence, so the client looks for one before calling it a lead.
  if (!place.website) return unverifiedScore();
  const platform = detectSocialPlatform(place.website);
  // A social profile is not a website, and needs no audit to say so.
  if (platform) return socialOnlyScore(platform);
  return pendingScore();
}

function errorResponse(error: unknown): NextResponse {
  if (error instanceof GeocodeError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.kind === "not-found" ? 404 : 502 }
    );
  }

  if (error instanceof OverpassError || error instanceof GeoapifyError) {
    return NextResponse.json(
      {
        error:
          "The map data service is overloaded right now. Try again in a minute, or add a free Geoapify key to .env.local for faster, more reliable searches.",
      },
      { status: 502 }
    );
  }

  console.error("Search failed:", error);
  return NextResponse.json(
    { error: "Something went wrong while searching for leads" },
    { status: 500 }
  );
}
