import { describe, expect, it, vi } from "vitest";
import { elementToPlace } from "@/lib/osm/toBusiness";
import { RawPlace } from "@/lib/providers/types";
import { markChains, pickOfficialWebsite, fetchBrandWebsites } from "./index";
import { chainScore } from "@/lib/audit/score";

function place(overrides: Partial<RawPlace> = {}): RawPlace {
  return { id: `osm:node/${Math.random()}`, source: "osm", name: "Corner Cafe", lat: 45.42, lng: -75.69, ...overrides };
}

describe("brand tags from OSM", () => {
  it("reads brand:wikidata, as on the AC Hotel in downtown Ottawa", () => {
    const result = elementToPlace({
      type: "node",
      id: 12862974499,
      lat: 45.43,
      lon: -75.68,
      tags: { name: "AC Hotel", tourism: "hotel", "brand:wikidata": "Q5653536" },
    });
    expect(result?.brand).toEqual({ name: undefined, wikidata: "Q5653536" });
  });

  it("falls back to operator tags and keeps the brand name", () => {
    const result = elementToPlace({
      type: "node",
      id: 1,
      lat: 1,
      lon: 1,
      tags: { name: "Tim Hortons", amenity: "cafe", brand: "Tim Hortons", "operator:wikidata": "Q175106" },
    });
    expect(result?.brand).toEqual({ name: "Tim Hortons", wikidata: "Q175106" });
  });

  it("leaves independents unbranded", () => {
    const result = elementToPlace({ type: "node", id: 2, lat: 1, lon: 1, tags: { name: "Joe's", amenity: "cafe" } });
    expect(result?.brand).toBeUndefined();
  });
});

describe("markChains", () => {
  it("treats a name seen three or more times in the city as a chain, even untagged", () => {
    const places = [
      place({ name: "Pizza Pizza" }),
      place({ name: "pizza pizza" }),
      place({ name: "Pizza Pizza Ltd" }),
      place({ name: "Luigi's" }),
    ];
    markChains(places);
    expect(places.slice(0, 3).every((p) => p.brand)).toBe(true);
    expect(places[3].brand).toBeUndefined();
  });

  it("does not call two same-named independents a chain", () => {
    const places = [place({ name: "Royal Pizza" }), place({ name: "Royal Pizza" })];
    markChains(places);
    expect(places.some((p) => p.brand)).toBe(false);
  });
});

describe("pickOfficialWebsite", () => {
  it("prefers the brand's own HTTPS site over regional variants", () => {
    expect(
      pickOfficialWebsite(["http://www.ac-hotels.com", "https://achotels.marriott.com/", "https://ac-hotels.marriott.com/"])
    ).toBe("https://achotels.marriott.com/");
  });

  it("returns undefined when Wikidata lists nothing", () => {
    expect(pickOfficialWebsite([])).toBeUndefined();
  });
});

describe("fetchBrandWebsites", () => {
  it("resolves brand websites from Wikidata in one batched call", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          entities: {
            Q5653536: {
              labels: { en: { value: "AC Hotels" } },
              claims: { P856: [{ mainsnak: { datavalue: { value: "https://achotels.marriott.com/" } } }] },
            },
            Q1: { labels: {}, claims: {} },
          },
        })
      )
    );

    const brands = await fetchBrandWebsites(["Q5653536", "Q1", "Q5653536"], fetchMock as unknown as typeof fetch);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(brands.get("Q5653536")).toEqual({ label: "AC Hotels", website: "https://achotels.marriott.com/" });
    expect(brands.get("Q1")).toEqual({ label: undefined, website: undefined });
  });

  it("returns an empty map instead of failing the search when Wikidata is down", async () => {
    const brands = await fetchBrandWebsites(
      ["Q9"],
      (async () => new Response("", { status: 503 })) as unknown as typeof fetch
    );
    expect(brands.size).toBe(0);
  });
});

describe("chainScore", () => {
  it("is not a lead and names the brand and its site", () => {
    const score = chainScore("AC Hotels", "https://achotels.marriott.com/");
    expect(score.status).toBe("CHAIN");
    expect(score.score).toBe(100);
    expect(score.reason).toContain("AC Hotels");
    expect(score.reason).toContain("achotels.marriott.com");
  });
});
