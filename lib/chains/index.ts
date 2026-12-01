import { createCache } from "@/lib/cache";
import { normalizeName } from "@/lib/providers/merge";
import { RawPlace } from "@/lib/providers/types";

/**
 * Chain and franchise detection.
 *
 * A franchise location (AC Hotel, Tim Hortons) has a website, but it is run by the
 * brand and lives on the brand's domain, so OpenStreetMap rarely tags the location with
 * one and no guess built from the location's name will find it. These are not website
 * leads at all: the local manager cannot buy their own site. They are recognised from
 * OSM's brand tags, or failing that from the same name recurring across the city, and
 * the brand's official site is looked up on Wikidata (free, keyless).
 */

/** Same normalized name this many times in one city reads as a chain, not a coincidence. */
const CHAIN_REPEAT_THRESHOLD = 3;

const WIKIDATA_API = "https://www.wikidata.org/w/api.php";
const WIKIDATA_BATCH = 50;
const REQUEST_TIMEOUT_MS = 8000;
const BRAND_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const USER_AGENT =
  "LeadHunter/1.0 (local business lead generation; +https://github.com/leadhunter)";

export interface BrandInfo {
  label?: string;
  website?: string;
}

/** Flags places whose name recurs across the city. Mutates and returns the array. */
export function markChains(places: RawPlace[]): RawPlace[] {
  const counts = new Map<string, number>();
  for (const p of places) {
    const key = normalizeName(p.name);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  for (const p of places) {
    if (p.brand) continue;
    if ((counts.get(normalizeName(p.name)) ?? 0) >= CHAIN_REPEAT_THRESHOLD) {
      p.brand = { name: p.name };
    }
  }
  return places;
}

/** Wikidata often lists several official sites; prefer the first HTTPS one. */
export function pickOfficialWebsite(urls: string[]): string | undefined {
  return urls.find((u) => u.startsWith("https://")) ?? urls[0];
}

const brandCache = createCache<BrandInfo>(BRAND_TTL_MS, 5000);

/**
 * Looks up brand names and official websites (Wikidata property P856) for a set of
 * Wikidata ids. Never throws: a Wikidata outage only means chains show no website.
 */
export async function fetchBrandWebsites(
  ids: string[],
  fetchImpl: typeof fetch = fetch
): Promise<Map<string, BrandInfo>> {
  const result = new Map<string, BrandInfo>();
  const missing: string[] = [];

  for (const id of new Set(ids.filter((id) => /^Q\d+$/.test(id)))) {
    const cached = brandCache.get(id);
    if (cached) result.set(id, cached);
    else missing.push(id);
  }

  for (let i = 0; i < missing.length; i += WIKIDATA_BATCH) {
    const batch = missing.slice(i, i + WIKIDATA_BATCH);
    const url = new URL(WIKIDATA_API);
    url.searchParams.set("action", "wbgetentities");
    url.searchParams.set("ids", batch.join("|"));
    url.searchParams.set("props", "claims|labels");
    url.searchParams.set("languages", "en|fr");
    url.searchParams.set("format", "json");

    try {
      const response = await fetchImpl(url.toString(), {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) continue;

      const data = (await response.json()) as {
        entities?: Record<
          string,
          {
            labels?: Record<string, { value?: string }>;
            claims?: { P856?: { mainsnak?: { datavalue?: { value?: unknown } } }[] };
          }
        >;
      };

      for (const id of batch) {
        const entity = data.entities?.[id];
        if (!entity) continue;
        const urls = (entity.claims?.P856 ?? [])
          .map((claim) => claim.mainsnak?.datavalue?.value)
          .filter((v): v is string => typeof v === "string");
        const info: BrandInfo = {
          label: entity.labels?.en?.value ?? entity.labels?.fr?.value,
          website: pickOfficialWebsite(urls),
        };
        brandCache.set(id, info);
        result.set(id, info);
      }
    } catch {
      // Leave this batch unresolved; the chains still show as chains.
    }
  }

  return result;
}
