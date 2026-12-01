import { lookup } from "node:dns/promises";
import { createCache, createCachedLoader } from "@/lib/cache";
import { pool } from "@/lib/rateLimit";
import { fetchPageHtml, isPrivateAddress } from "@/lib/audit/fetchSite";
import { candidateDomains } from "./candidates";
import { BusinessIdentity, htmlToText, pageMatchesBusiness } from "./verify";

export { candidateDomains } from "./candidates";
export { pageMatchesBusiness, htmlToText } from "./verify";

export interface DiscoveryInput extends BusinessIdentity {
  industry?: string;
  countryCode?: string;
}

export interface DiscoveryResult {
  /** Verified homepage, when one was found. */
  website?: string;
  /** How many guessed domains were checked, for an honest "not found" message. */
  checked: number;
}

const DNS_TIMEOUT_MS = 3000;
const DNS_CONCURRENCY = 8;
/** Pages fetched per business. Most guesses never resolve, so this is rarely reached. */
const MAX_PAGE_FETCHES = 6;
const DISCOVERY_TTL_MS = 6 * 60 * 60 * 1000;

const cache = createCache<DiscoveryResult>(DISCOVERY_TTL_MS, 5000);

const loadDiscovery = createCachedLoader(cache, async (key: string) =>
  runDiscovery(JSON.parse(key) as DiscoveryInput)
);

/**
 * Looks for a website the map data did not list, by checking the domains the business
 * would most plausibly own and keeping only a page that verifiably belongs to it.
 */
export function discoverWebsite(input: DiscoveryInput): Promise<DiscoveryResult> {
  const key = JSON.stringify({
    name: input.name,
    industry: input.industry,
    countryCode: input.countryCode,
    phone: input.phone,
    address: input.address,
    city: input.city,
  });
  return loadDiscovery(key);
}

async function runDiscovery(input: DiscoveryInput): Promise<DiscoveryResult> {
  const domains = candidateDomains(input);

  const resolves = await pool(
    domains.map((domain) => () => resolvesPublicly(domain)),
    DNS_CONCURRENCY
  );
  const live = domains.filter((_, i) => resolves[i]).slice(0, MAX_PAGE_FETCHES);

  for (const domain of live) {
    const page =
      (await fetchPageHtml(`https://${domain}`)) ?? (await fetchPageHtml(`http://${domain}`));
    if (page && pageMatchesBusiness(htmlToText(page.html), input)) {
      return { website: homepage(page.finalUrl), checked: domains.length };
    }
  }

  return { checked: domains.length };
}

async function resolvesPublicly(domain: string): Promise<boolean> {
  try {
    const addresses = await Promise.race([
      lookup(domain, { all: true }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("dns-timeout")), DNS_TIMEOUT_MS)),
    ]);
    return addresses.length > 0 && addresses.every(({ address }) => !isPrivateAddress(address));
  } catch {
    return false;
  }
}

function homepage(url: string): string {
  try {
    return `${new URL(url).origin}/`;
  } catch {
    return url;
  }
}

export function clearDiscoveryCache(): void {
  cache.clear();
}
