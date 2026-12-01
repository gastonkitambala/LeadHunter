import { createCache } from "@/lib/cache";
import { createLimiter, sleep } from "@/lib/rateLimit";
import { elementToPlace, OverpassElement } from "@/lib/osm/toBusiness";
import { SEARCH_TAGS } from "./industryTags";
import { GeoArea, RawPlace } from "./types";

/**
 * Business search via the Overpass API.
 *
 * Overpass is free, keyless, and run on donated infrastructure, so it rate-limits hard
 * and the public instances go down regularly. We rotate through mirrors on failure and
 * cache aggressively.
 */

const MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

const USER_AGENT =
  "LeadHunter/1.0 (local business lead generation; +https://github.com/leadhunter)";
/**
 * A whole-city query is heavy: all of Austin is ~4,900 businesses and took 35-85s on
 * the public instance in testing. The server-side timeout has to allow for that.
 */
const QUERY_TIMEOUT_S = 120;
const REQUEST_TIMEOUT_MS = 130_000;
const RESULT_LIMIT = 5000;
const SEARCH_TTL_MS = 60 * 60 * 1000;

export class OverpassError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OverpassError";
  }
}

const limiter = createLimiter(700);
const cache = createCache<RawPlace[]>(SEARCH_TTL_MS, 200);

/**
 * Builds the Overpass QL query for every known industry in an area.
 *
 * One clause per tag key with a value regex (`shop~"^(bakery|florist|...)$"`) rather
 * than one clause per tag: measured on the public instance, ~45 separate clauses ran
 * twice as long as eight regex clauses for the same results. `["name"]` drops unnamed
 * features, which are never leads. `qt` output skips sorting by id, which is cheaper.
 */
export function buildQuery(area: GeoArea): string {
  const scope = area.bbox
    ? `(${area.bbox.join(",")})`
    : `(around:${area.radiusM},${area.lat},${area.lng})`;

  const clauses = Object.entries(SEARCH_TAGS).map(
    ([key, values]) => `  nwr["${key}"~"^(${values.join("|")})$"]["name"]${scope};`
  );

  return [
    `[out:json][timeout:${QUERY_TIMEOUT_S}];`,
    "(",
    ...clauses,
    ");",
    `out tags center qt ${RESULT_LIMIT};`,
  ].join("\n");
}

export async function searchOverpass(area: GeoArea): Promise<RawPlace[]> {
  const query = buildQuery(area);

  const cached = cache.get(query);
  if (cached) return cached;

  const places = parseElements(await runQuery(query));
  cache.set(query, places);
  return places;
}

/**
 * Statuses that mean "busy, come back", not "your query is wrong".
 *
 * The public Overpass instance answers a perfectly valid query with 504 a good share
 * of the time, then serves the identical query in under two seconds moments later. So
 * retrying the same mirror matters at least as much as rotating to the next one.
 */
const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);

// Each attempt can legitimately run for two minutes, so retry less than a small query would.
const MAX_ROUNDS = 2;
const BACKOFF_MS = [0, 2000];

/**
 * 429 means we are out of query slots for this IP, not that the server is momentarily
 * busy. Overpass grants two concurrent slots and releases them on a timer, so this
 * needs a wait long enough for one to actually come back.
 */
const RATE_LIMIT_BACKOFF_MS = 6000;

/**
 * One deadline for the whole search, across every mirror and round. Without it a mirror
 * that hangs until its own timeout repeats that wait for each retry: three mirrors over
 * two rounds at two minutes apiece would leave the user watching a spinner for 13 minutes.
 */
const TOTAL_BUDGET_MS = 150_000;
/** Not worth starting an attempt with less time than this left; a city query needs it. */
const MIN_ATTEMPT_MS = 15_000;

async function runQuery(query: string): Promise<OverpassElement[]> {
  const failures: string[] = [];
  const deadline = Date.now() + TOTAL_BUDGET_MS;

  rounds: for (let round = 0; round < MAX_ROUNDS; round++) {
    if (BACKOFF_MS[round] > 0) await sleep(BACKOFF_MS[round]);

    let rateLimited = false;

    for (const mirror of MIRRORS) {
      const remaining = deadline - Date.now();
      if (remaining < MIN_ATTEMPT_MS) {
        failures.push("gave up waiting");
        break rounds;
      }
      const outcome = await attempt(mirror, query, Math.min(REQUEST_TIMEOUT_MS, remaining));

      if (outcome.ok) return outcome.elements;

      failures.push(`${hostOf(mirror)} ${outcome.reason}`);

      if (!outcome.retryable) {
        // A rejected query will be rejected identically everywhere; stop early.
        throw new OverpassError(`OpenStreetMap rejected the query: ${outcome.reason}`);
      }
      if (outcome.rateLimited) rateLimited = true;
    }

    if (rateLimited && round < MAX_ROUNDS - 1) await sleep(RATE_LIMIT_BACKOFF_MS);
  }

  throw new OverpassError(
    `Every OpenStreetMap mirror was unavailable (${dedupe(failures).join("; ")})`
  );
}

type Attempt =
  | { ok: true; elements: OverpassElement[] }
  | { ok: false; reason: string; retryable: boolean; rateLimited?: boolean };

async function attempt(mirror: string, query: string, timeoutMs: number): Promise<Attempt> {
  try {
    const response = await limiter(() =>
      fetch(mirror, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": USER_AGENT,
          Accept: "application/json",
        },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(timeoutMs),
      })
    );

    if (!response.ok) {
      return {
        ok: false,
        reason: `HTTP ${response.status}`,
        retryable: RETRYABLE_STATUS.has(response.status),
        rateLimited: response.status === 429,
      };
    }

    const payload = (await response.json()) as { elements?: OverpassElement[] };
    return { ok: true, elements: payload.elements ?? [] };
  } catch (error) {
    // Network faults and timeouts are always worth another go.
    return {
      ok: false,
      reason: error instanceof Error ? error.message : "request failed",
      retryable: true,
    };
  }
}

function dedupe(values: string[]): string[] {
  return Array.from(new Set(values));
}

export function parseElements(elements: OverpassElement[]): RawPlace[] {
  const places: RawPlace[] = [];

  for (const element of elements) {
    const place = elementToPlace(element);
    if (place) places.push(place);
  }

  return places;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export function clearOverpassCache(): void {
  cache.clear();
}
