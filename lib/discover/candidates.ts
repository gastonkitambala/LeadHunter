/**
 * Guesses the domains a local business is likely to own.
 *
 * OpenStreetMap's `website` tag is missing for most small businesses, even ones with a
 * perfectly good site, so "no tag" cannot be reported as "no website". Small businesses
 * overwhelmingly register a domain built from their own name, sometimes with their trade
 * appended ("kangdentistry.ca"), under their country's TLD or .com. These guesses are
 * cheap to check, and every hit is verified against the page content before it is used.
 */

export interface CandidateInput {
  name: string;
  industry?: string;
  /** ISO 3166-1 alpha-2, lowercase. */
  countryCode?: string;
}

const MAX_CANDIDATES = 30;

/** Titles and credentials that are part of a listing name but rarely of a domain. */
export const HONORIFICS = new Set([
  "dr", "doctor", "dds", "dmd", "md", "phd", "dc", "od", "dvm", "cpa", "esq", "mr", "mrs", "ms",
]);

/** Legal suffixes and joining words. */
export const NOISE_WORDS = new Set([
  "inc", "llc", "ltd", "llp", "co", "corp", "corporation", "company", "gmbh", "pty", "plc",
  "the", "and", "of", "et", "de",
]);

/** Words a business in each industry commonly appends to its name in a domain. */
const INDUSTRY_WORDS: Record<string, string[]> = {
  dentist: ["dental", "dentistry", "dentist"],
  doctor: ["medical", "clinic"],
  chiropractor: ["chiropractic", "chiro"],
  optometrist: ["optometry", "eyecare"],
  "physical therapy": ["physio", "physiotherapy"],
  veterinarian: ["vet", "veterinary"],
  "law firm": ["law", "legal"],
  accounting: ["cpa", "accounting"],
  "hair salon": ["salon", "hair"],
  barbershop: ["barbershop", "barber"],
  "nail salon": ["nails", "nailsalon"],
  "auto repair": ["auto", "automotive"],
  plumber: ["plumbing"],
  electrician: ["electric", "electrical"],
  hvac: ["hvac", "heating"],
  roofing: ["roofing"],
  landscaping: ["landscaping"],
  painting: ["painting"],
  carpenter: ["carpentry"],
  "cleaning service": ["cleaning"],
  locksmith: ["locksmith"],
  "real estate": ["realty", "realestate"],
  insurance: ["insurance"],
  photographer: ["photography"],
  "tattoo studio": ["tattoo"],
  restaurant: ["restaurant"],
  pizza: ["pizza"],
  cafe: ["cafe", "coffee"],
  bakery: ["bakery"],
  bar: ["bar", "pub"],
  gym: ["fitness", "gym"],
  florist: ["flowers", "florist"],
};

/** Countries whose businesses register under a second-level domain. */
const COUNTRY_TLDS: Record<string, string> = {
  gb: "co.uk",
  uk: "co.uk",
  au: "com.au",
  nz: "co.nz",
  za: "co.za",
  in: "co.in",
  jp: "co.jp",
  br: "com.br",
  mx: "com.mx",
};

export function nameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    // "Tony's" is "tonys" in a domain, never "tony-s".
    .replace(/['’`]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 0);
}

export function industryWords(industry: string | undefined): string[] {
  if (!industry) return [];
  const key = industry.toLowerCase();
  return INDUSTRY_WORDS[key] ?? [key.replace(/[^a-z0-9]/g, "")].filter(Boolean);
}

function tldsFor(countryCode: string | undefined): string[] {
  const code = countryCode?.toLowerCase();
  if (!code || code === "us") return ["com"];
  return [COUNTRY_TLDS[code] ?? code, "com"];
}

export function candidateDomains({ name, industry, countryCode }: CandidateInput): string[] {
  const tokens = nameTokens(name);
  const hasHonorific = tokens.some((t) => HONORIFICS.has(t));
  const core = tokens.filter((t) => !HONORIFICS.has(t) && !NOISE_WORDS.has(t));
  if (core.length === 0) return [];

  const trade = industryWords(industry);
  const coreHasTrade = core.some((t) => trade.includes(t) || trade.some((w) => t.startsWith(w)));
  const stems: string[] = [];

  stems.push(core.join(""));
  if (core.length > 1) stems.push(core.join("-"));
  if (hasHonorific) stems.push(`dr${core.join("")}`);

  if (!coreHasTrade) {
    // Practices named after a person are usually "<surname><trade>". A surname on its
    // own is never tried: kang.com belongs to someone else entirely.
    const surname = core[core.length - 1];
    for (const word of trade) {
      if (core.length > 1 || hasHonorific) stems.push(`${surname}${word}`);
      stems.push(`${core.join("")}${word}`);
    }
  } else if (core.length > 1) {
    // "Golden Crust Bakery" may own goldencrust.com.
    const withoutTrade = core.filter((t) => !trade.some((w) => t.startsWith(w)));
    if (withoutTrade.length > 0) stems.push(withoutTrade.join(""));
  }

  if (core.length >= 3) stems.push(core.slice(0, 2).join(""));

  const domains: string[] = [];
  const seen = new Set<string>();
  for (const tld of tldsFor(countryCode)) {
    for (const stem of stems) {
      if (stem.length < 3 || stem.length > 63 || stem.startsWith("-")) continue;
      const domain = `${stem}.${tld}`;
      if (seen.has(domain)) continue;
      seen.add(domain);
      domains.push(domain);
    }
  }

  return domains.slice(0, MAX_CANDIDATES);
}
