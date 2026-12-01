import { describe, expect, it } from "vitest";
import { candidateDomains } from "./candidates";
import { pageMatchesBusiness, htmlToText } from "./verify";

describe("candidateDomains", () => {
  it("finds the real domain of a dentist named after the doctor (Dr. Roy Kang, Ottawa)", () => {
    const domains = candidateDomains({
      name: "Dr. Roy Kang",
      industry: "Dentist",
      countryCode: "ca",
    });

    expect(domains).toContain("kangdentistry.ca");
    expect(domains).toContain("roykang.ca");
    expect(domains).toContain("drroykang.com");
  });

  it("uses the country TLD and .com, nothing else", () => {
    const domains = candidateDomains({ name: "Golden Crust Bakery", industry: "Bakery", countryCode: "gb" });

    expect(domains).toContain("goldencrustbakery.co.uk");
    expect(domains).toContain("goldencrustbakery.com");
    expect(domains.every((d) => d.endsWith(".co.uk") || d.endsWith(".com"))).toBe(true);
  });

  it("drops apostrophes, accents and legal suffixes", () => {
    const domains = candidateDomains({ name: "Tony's Café Inc.", industry: "Cafe", countryCode: "us" });

    expect(domains).toContain("tonyscafe.com");
    expect(domains.some((d) => d.includes("inc"))).toBe(false);
  });

  it("never guesses a bare surname on its own, which would match unrelated sites", () => {
    const domains = candidateDomains({ name: "Dr. Roy Kang", industry: "Dentist", countryCode: "ca" });

    expect(domains).not.toContain("kang.ca");
    expect(domains).not.toContain("kang.com");
  });

  it("returns a bounded, duplicate-free list", () => {
    const domains = candidateDomains({
      name: "Smith & Sons Plumbing and Heating Services",
      industry: "Plumber",
      countryCode: "us",
    });

    expect(domains.length).toBeLessThanOrEqual(30);
    expect(new Set(domains).size).toBe(domains.length);
  });

  it("returns nothing for a name with no usable letters", () => {
    expect(candidateDomains({ name: "!!!", industry: "Cafe", countryCode: "us" })).toEqual([]);
  });
});

describe("pageMatchesBusiness", () => {
  const kang = {
    name: "Dr. Roy Kang",
    address: "1347 Stittsville Main Street",
    city: "Ottawa",
  };

  it("accepts a page naming the business and its street", () => {
    const text = htmlToText(
      "<title>Kang Dentistry</title><p>Dr. Roy Kang welcomes you.</p><p>1347 Stittsville Main St, Stittsville ON</p>"
    );
    expect(pageMatchesBusiness(text, kang)).toBe(true);
  });

  it("accepts a page showing the listed phone number in any format", () => {
    const text = htmlToText("<p>Call us: +1 (613) 831-2021</p><p>Kang Family Dental</p>");
    expect(pageMatchesBusiness(text, { name: "Dr. Roy Kang", phone: "613-831-2021", city: "Ottawa" })).toBe(true);
  });

  it("rejects a site that shares the surname but is somewhere else", () => {
    const text = htmlToText("<p>Kang Law Group, 500 Wilshire Blvd, Los Angeles CA</p>");
    expect(pageMatchesBusiness(text, kang)).toBe(false);
  });

  it("rejects a parked or for-sale domain even if it echoes the name", () => {
    const text = htmlToText("<p>roykang.ca is for sale! Stittsville Roy Kang. Buy this domain.</p>");
    expect(pageMatchesBusiness(text, kang)).toBe(false);
  });

  it("ignores text inside scripts and styles", () => {
    const text = htmlToText('<script>var a="Roy Kang Stittsville"</script><p>Hello</p>');
    expect(pageMatchesBusiness(text, kang)).toBe(false);
  });
});
