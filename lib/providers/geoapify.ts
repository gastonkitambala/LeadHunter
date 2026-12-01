import { createCache } from "@/lib/cache";
import { pool } from "@/lib/rateLimit";
import { placeFromTags } from "@/lib/osm/toBusiness";
import { GeoArea, RawPlace } from "./types";

/**
 * Business search via the Geoapify Places API.
 *
 * Geoapify serves OpenStreetMap data from its own infrastructure, so it answers in
 * seconds where the public Overpass instance can take a minute or fail outright. It
 * needs a free API key; without one the search route falls back to Overpass.
 *
 * Each result carries the original OSM tags in `datasource.raw`, which go through the
 * same `placeFromTags` mapping as Overpass results, so both sources classify
 * industries and read websites identically.
 */

const ENDPOINT = "https://api.geoapify.com/v2/places";

/**
 * Parent categories covering every industry in industryTags. Parents include their
 * children, and anything that does not classify into a known industry is dropped
 * downstream, so being broad here is safe.
 */
const CATEGORIES = [
  "accommodation",
  "catering",
  "commercial",
  "healthcare",
  "service",
  "office",
  "sport",
  "childcare",
  "pet",
];

/** The API's maximum page size. */
const PAGE_SIZE = 500;
/** Geoapify's free plan allows 5 requests a second; stay comfortably under it. */
const CATEGORY_CONCURRENCY = 3;
/** Caps API credits per search; a large city still fits. */
const MAX_PLACES = 5000;
const REQUEST_TIMEOUT_MS = 20_000;
const SEARCH_TTL_MS = 6 * 60 * 60 * 1000;

const OSM_TYPES: Record<string, string> = { n: "node", w: "way", r: "relation" };

export class GeoapifyError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "GeoapifyError";
  }
}

interface GeoapifyFeature {
  geometry?: { coordinates?: number[] };
  properties?: {
    place_id?: string;
    name?: string;
    lat?: number;
    lon?: number;
    address_line2?: string;
    website?: string;
    opening_hours?: string;
    contact?: { phone?: string };
    datasource?: { raw?: Record<string, string | number> };
  };
}

const cache = createCache<RawPlace[]>(SEARCH_TTL_MS, 100);

function apiKey(): string | undefined {
  return process.env.GEOAPIFY_API_KEY?.trim() || undefined;
}

export function isGeoapifyEnabled(): boolean {
  return apiKey() !== undefined;
}

/** `filter` parameter for an area: its bounding box, or a circle when there is none. */
export function areaFilter(area: GeoArea): string {
  if (area.bbox) {
    const [south, west, north, east] = area.bbox;
    return `rect:${west},${south},${east},${north}`;
  }
  return `circle:${area.lng},${area.lat},${area.radiusM}`;
}

export async function searchGeoapify(area: GeoArea): Promise<RawPlace[]> {
  const key = apiKey();
  if (!key) throw new GeoapifyError("GEOAPIFY_API_KEY is not set");

  const filter = areaFilter(area);
  const cached = cache.get(filter);
  if (cached) return cached;

  const places: RawPlace[] = [];
  const seen = new Set<string>();

  // One request per category. Geoapify returns nothing at all for a combined request
  // when any one of its categories has no matches in the area: Stittsville, Ottawa
  // has no hotels, so "accommodation,catering,..." came back empty while "catering"
  // alone returned 49 places.
  const perCategory = await pool(
    CATEGORIES.map((category) => () => fetchCategory(key, category, filter)),
    CATEGORY_CONCURRENCY
  );

  for (const features of perCategory) {
    for (const place of parseGeoapify(features)) {
      if (seen.has(place.id)) continue;
      seen.add(place.id);
      places.push(place);
    }
  }

  cache.set(filter, places);
  return places;
}

async function fetchCategory(
  key: string,
  category: string,
  filter: string
): Promise<GeoapifyFeature[]> {
  const features: GeoapifyFeature[] = [];
  for (let offset = 0; offset < MAX_PLACES; offset += PAGE_SIZE) {
    const page = await fetchPage(key, category, filter, offset);
    features.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return features;
}

async function fetchPage(
  key: string,
  category: string,
  filter: string,
  offset: number
): Promise<GeoapifyFeature[]> {
  const params = new URLSearchParams({
    categories: category,
    filter,
    limit: String(PAGE_SIZE),
    offset: String(offset),
    apiKey: key,
  });

  let response: Response;
  try {
    response = await fetch(`${ENDPOINT}?${params}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new GeoapifyError(
      `Geoapify request failed: ${error instanceof Error ? error.message : "network error"}`
    );
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new GeoapifyError(
      `Geoapify returned HTTP ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`,
      response.status
    );
  }

  const payload = (await response.json()) as { features?: GeoapifyFeature[] };
  return payload.features ?? [];
}

/** Maps Geoapify features to places. Features that match no known industry are dropped. */
export function parseGeoapify(features: GeoapifyFeature[]): RawPlace[] {
  const places: RawPlace[] = [];

  for (const feature of features) {
    const props = feature.properties ?? {};
    const lng = props.lon ?? feature.geometry?.coordinates?.[0];
    const lat = props.lat ?? feature.geometry?.coordinates?.[1];
    if (lat === undefined || lng === undefined) continue;

    const raw = props.datasource?.raw ?? {};
    const tags: Record<string, string> = {};
    for (const [key, value] of Object.entries(raw)) tags[key] = String(value);

    // Geoapify normalizes a few fields; use them where the raw tags are missing.
    tags.name ??= props.name ?? "";
    if (props.website) tags.website ??= props.website;
    if (props.contact?.phone) tags.phone ??= props.contact.phone;
    if (props.opening_hours) tags.opening_hours ??= props.opening_hours;

    const osmType = OSM_TYPES[tags.osm_type] ?? tags.osm_type;
    const id =
      osmType && tags.osm_id
        ? `osm:${osmType}/${tags.osm_id}`
        : `geoapify:${props.place_id ?? `${lat},${lng}`}`;

    const place = placeFromTags(id, "geoapify", tags, lat, lng);
    if (!place || !place.industry) continue;

    place.address ??= props.address_line2;
    places.push(place);
  }

  return places;
}

export function clearGeoapifyCache(): void {
  cache.clear();
}
