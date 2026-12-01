import { createCache, createCachedLoader } from "@/lib/cache";

/**
 * City suggestions for the search box, via Photon (photon.komoot.io).
 *
 * Nominatim's usage policy forbids autocomplete against its public server, so type-ahead
 * goes to Photon instead: also keyless and built on OpenStreetMap, but designed for
 * search-as-you-type. Results are restricted to settlements so streets and shops never
 * show up in a box that only accepts places.
 */

const PHOTON_URL = "https://photon.komoot.io/api/";
const USER_AGENT =
  "LeadHunter/1.0 (local business lead generation; +https://github.com/leadhunter)";
const SUGGEST_TTL_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 5_000;
const MAX_SUGGESTIONS = 6;
export const MIN_QUERY_LENGTH = 2;

/** Languages Photon can return names in. Anything else falls back to English. */
const LANGUAGES = new Set(["en", "de", "fr"]);

export function pickLanguage(lang: string | null | undefined): string {
  const primary = (lang ?? "").slice(0, 2).toLowerCase();
  return LANGUAGES.has(primary) ? primary : "en";
}

const PLACE_TAGS = [
  "place:city",
  "place:town",
  "place:village",
  "place:suburb",
  "place:municipality",
];

export interface PlaceSuggestion {
  /** Stable key for list rendering. */
  id: string;
  name: string;
  /** Region context shown under the name, e.g. "Ontario, Canada". */
  detail: string;
  /** Full text to search with; specific enough for Nominatim to pick the same place. */
  label: string;
}

interface PhotonFeature {
  properties?: {
    osm_type?: string;
    osm_id?: number;
    name?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
  };
}

export class SuggestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SuggestError";
  }
}

export function toSuggestions(features: PhotonFeature[]): PlaceSuggestion[] {
  const seen = new Set<string>();
  const out: PlaceSuggestion[] = [];

  for (const feature of features) {
    const p = feature.properties;
    if (!p?.name) continue;

    // A suburb is ambiguous without its parent city ("Stittsville, Ottawa").
    const parent = p.city && p.city !== p.name ? p.city : undefined;
    const region = [parent, p.state, p.country].filter(Boolean) as string[];
    const label = [p.name, ...region].join(", ");

    // OSM often holds the same town as both a node and a boundary relation.
    const dedupeKey = label.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    out.push({
      id: `${p.osm_type ?? "X"}${p.osm_id ?? out.length}`,
      name: p.name,
      detail: region.join(", "),
      label,
    });
    if (out.length >= MAX_SUGGESTIONS) break;
  }

  return out;
}

async function requestSuggestions(key: string): Promise<PlaceSuggestion[]> {
  const [lang, query] = splitKey(key);
  const url = new URL(PHOTON_URL);
  url.searchParams.set("q", query);
  url.searchParams.set("lang", lang);
  // Ask for extra so dedupe still leaves a full list.
  url.searchParams.set("limit", String(MAX_SUGGESTIONS * 2));
  for (const tag of PLACE_TAGS) url.searchParams.append("osm_tag", tag);

  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new SuggestError(`Photon returned HTTP ${response.status}`);
  }

  const body = (await response.json()) as { features?: PhotonFeature[] };
  return toSuggestions(Array.isArray(body.features) ? body.features : []);
}

const cache = createCache<PlaceSuggestion[]>(SUGGEST_TTL_MS, 1000);
const loadSuggestions = createCachedLoader(cache, requestSuggestions);

function splitKey(key: string): [string, string] {
  const sep = key.indexOf(":");
  return [key.slice(0, sep), key.slice(sep + 1)];
}

export async function suggestPlaces(query: string, lang?: string): Promise<PlaceSuggestion[]> {
  const normalized = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (normalized.length < MIN_QUERY_LENGTH) return [];
  return loadSuggestions(`${pickLanguage(lang)}:${normalized}`);
}

export function clearSuggestCache(): void {
  cache.clear();
}
