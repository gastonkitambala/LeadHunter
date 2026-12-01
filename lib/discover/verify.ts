import { HONORIFICS, NOISE_WORDS, nameTokens } from "./candidates";

/**
 * Decides whether a fetched page really belongs to a given business.
 *
 * A guessed domain that resolves proves nothing: roykang.com could be anyone. Telling
 * a lead "you have no website" when they do is embarrassing, but pitching them a stranger's
 * site is worse, so a page is accepted only on strong evidence: the business's own phone
 * number, or every word of its name together with its street or city.
 */

export interface BusinessIdentity {
  name: string;
  phone?: string;
  address?: string;
  city?: string;
}

const PARKED_PATTERNS = [
  /\b(?:domain|site) (?:is |may be )?for sale\b/,
  /\bbuy this domain\b/,
  /\bparked (?:free|domain|page)\b/,
  /\bdomain parking\b/,
  /\bthis domain (?:has been|is) registered\b/,
];

const STREET_TYPES = new Set([
  "street", "st", "avenue", "ave", "road", "rd", "boulevard", "blvd", "drive", "dr", "lane",
  "ln", "way", "court", "ct", "place", "pl", "crescent", "cres", "highway", "hwy", "parkway",
  "pkwy", "north", "south", "east", "west", "main",
]);

/** Visible text of a page, lowercased, with scripts, styles and comments removed. */
export function htmlToText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#0?39;|&apos;|&rsquo;/gi, "'")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ");
}

export function pageMatchesBusiness(text: string, business: BusinessIdentity): boolean {
  if (PARKED_PATTERNS.some((pattern) => pattern.test(text))) return false;
  if (phoneAppears(text, business.phone)) return true;
  return nameAppears(text, business.name) && localityAppears(text, business);
}

function phoneAppears(text: string, phone: string | undefined): boolean {
  const digits = phone?.replace(/\D/g, "") ?? "";
  if (digits.length < 7) return false;
  // Compare national numbers so "+1 613…" on the page matches "613…" in the listing.
  const wanted = digits.slice(-Math.min(10, digits.length));

  for (const match of text.matchAll(/\+?\d[\d\s().-]{5,}\d/g)) {
    if (match[0].replace(/\D/g, "").endsWith(wanted)) return true;
  }
  return false;
}

function nameAppears(text: string, name: string): boolean {
  const words = nameTokens(name).filter(
    (t) => t.length >= 3 && !HONORIFICS.has(t) && !NOISE_WORDS.has(t)
  );
  if (words.length === 0) return false;
  const pageWords = new Set(text.split(/[^a-z0-9]+/));
  return words.every((word) => pageWords.has(word));
}

function localityAppears(text: string, { address, city }: BusinessIdentity): boolean {
  const streetWords = (address?.split(",")[0] ?? "")
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 4 && !STREET_TYPES.has(w));
  const cityWords = (city?.split(",")[0] ?? "")
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 3);

  const pageWords = new Set(text.split(/[^a-z0-9]+/));
  if (streetWords.length > 0 && streetWords.every((w) => pageWords.has(w))) return true;
  return cityWords.length > 0 && cityWords.every((w) => pageWords.has(w));
}
