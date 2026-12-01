import { join } from "node:path";
import { fetchPageHtml } from "@/lib/audit/fetchSite";
import { createTavilyProvider } from "./providers/tavily";
import { SearchProviderError, WebsiteSearchProvider } from "./providers/types";
import { createUsageTracker, UsageTracker } from "./usage";
import { BusinessIdentity, htmlToText, pageMatchesBusiness } from "./verify";

/**
 * Finds a website by web search, for leads the free domain check came up empty on.
 *
 * Search results are only candidates. Each one has to pass the same content check as a
 * guessed domain (the business's phone, or its full name plus its street or city),
 * so a directory listing or a namesake elsewhere is never reported as their site.
 */

export interface SearchInput extends BusinessIdentity {
  industry?: string;
}

export type SearchOutcome =
  | { status: "found"; website: string; remaining: number }
  | { status: "not-found"; remaining: number }
  | { status: "limit-reached" }
  | { status: "not-configured" }
  | { status: "error"; message: string };

const MAX_CANDIDATES = 4;

/** Sites that list businesses rather than being one, matched as the domain or a parent of it. */
const NOT_OWN_DOMAINS = [
  "facebook.com", "fb.com", "instagram.com", "twitter.com", "x.com", "tiktok.com",
  "linkedin.com", "youtube.com", "wikipedia.org", "goo.gl", "bing.com", "apple.com",
  "mapquest.com", "foursquare.com", "yp.com", "411.ca", "canada411.ca", "bbb.org", "manta.com",
  "ratemds.com", "healthgrades.com", "zocdoc.com", "vitals.com", "doordash.com", "ubereats.com",
  "skipthedishes.com", "grubhub.com", "homestars.com", "angi.com", "thumbtack.com",
  "zomato.com", "restaurantguru.com", "brownbook.net", "chamberofcommerce.com",
  "zoominfo.com", "dnb.com", "opencorporates.com", "waze.com", "reddit.com",
];

/** Brands with a site per country (yelp.ca, yelp.com), matched as a whole domain label. */
const NOT_OWN_BRANDS = new Set([
  "yelp", "google", "pinterest", "tripadvisor", "yellowpages", "whitepages", "nextdoor",
  "opentable", "houzz", "groupon", "cylex", "hotfrog", "kijiji", "craigslist", "indeed",
  "glassdoor",
]);

function isDirectory(host: string): boolean {
  if (NOT_OWN_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`))) {
    return true;
  }
  return host.split(".").some((label) => NOT_OWN_BRANDS.has(label));
}

export function ownSiteCandidates(urls: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of urls) {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      continue;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;

    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (isDirectory(host)) continue;
    if (seen.has(host)) continue;

    seen.add(host);
    result.push(url.toString());
    if (result.length === MAX_CANDIDATES) break;
  }

  return result;
}

export function buildSearchQuery({ name, industry, address, city }: SearchInput): string {
  const parts = [`"${name.trim()}"`];
  if (industry) parts.push(industry);
  if (address && address.trim().toLowerCase() !== city?.trim().toLowerCase()) parts.push(address);
  if (city) parts.push(city.split(",")[0].trim());
  return parts.join(" ");
}

let configured: { provider: WebsiteSearchProvider; usage: UsageTracker } | null | undefined;

/** The configured provider, or null when no search key is set. */
function getSearch() {
  if (configured !== undefined) return configured;

  const key = process.env.TAVILY_API_KEY?.trim();
  if (!key) return (configured = null);

  const limit = Number(process.env.TAVILY_MONTHLY_LIMIT) || undefined;
  const provider = createTavilyProvider(key, fetch, limit);
  const usage = createUsageTracker(
    join(process.cwd(), ".data", "search-usage.json"),
    provider.monthlyLimit
  );
  return (configured = { provider, usage });
}

export function webSearchStatus(): { enabled: boolean; provider?: string; remaining?: number } {
  const search = getSearch();
  if (!search) return { enabled: false };
  return {
    enabled: true,
    provider: search.provider.label,
    remaining: search.usage.remaining(search.provider.id),
  };
}

export async function searchForWebsite(input: SearchInput): Promise<SearchOutcome> {
  const search = getSearch();
  if (!search) return { status: "not-configured" };

  const { provider, usage } = search;
  if (!usage.tryConsume(provider.id)) return { status: "limit-reached" };

  let urls: string[];
  try {
    urls = await provider.search(buildSearchQuery(input));
  } catch (error) {
    if (error instanceof SearchProviderError && error.kind === "quota") {
      usage.markExhausted(provider.id);
      return { status: "limit-reached" };
    }
    return {
      status: "error",
      message: error instanceof SearchProviderError && error.kind === "auth"
        ? "The search API key was rejected. Check TAVILY_API_KEY in .env.local"
        : "The web search failed. Try again in a moment",
    };
  }

  const remaining = usage.remaining(provider.id);

  for (const candidate of ownSiteCandidates(urls)) {
    // The result is often an inner page (Contact, About) carrying the address; the
    // homepage is checked too, since that is where name and phone usually are.
    const homepage = `${new URL(candidate).origin}/`;
    for (const url of candidate === homepage ? [candidate] : [candidate, homepage]) {
      const page = await fetchPageHtml(url);
      if (page && pageMatchesBusiness(htmlToText(page.html), input)) {
        return { status: "found", website: `${new URL(page.finalUrl).origin}/`, remaining };
      }
    }
  }

  return { status: "not-found", remaining };
}

/** Test hook: forget the cached provider so a changed environment is picked up. */
export function resetWebSearch(): void {
  configured = undefined;
}
