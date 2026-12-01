import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  areaFilter,
  clearGeoapifyCache,
  GeoapifyError,
  parseGeoapify,
  searchGeoapify,
} from "./geoapify";
import { GeoArea } from "./types";

const AREA: GeoArea = {
  displayName: "Austin, Texas, United States",
  lat: 30.2672,
  lng: -97.7431,
  bbox: [30.0986, -97.9383, 30.5168, -97.5614],
  radiusM: 15_000,
};

function feature(raw: Record<string, string | number>, extra: Record<string, unknown> = {}) {
  return {
    geometry: { coordinates: [-97.74, 30.26] as [number, number] },
    properties: { lat: 30.26, lon: -97.74, datasource: { raw }, ...extra },
  };
}

describe("areaFilter", () => {
  it("turns a south-west-north-east box into Geoapify's lon,lat order", () => {
    expect(areaFilter(AREA)).toBe("rect:-97.9383,30.0986,-97.5614,30.5168");
  });

  it("falls back to a circle without a box", () => {
    expect(areaFilter({ ...AREA, bbox: undefined })).toBe("circle:-97.7431,30.2672,15000");
  });
});

describe("parseGeoapify", () => {
  it("maps raw OSM tags through the shared place mapping", () => {
    const [place] = parseGeoapify([
      feature({
        name: "Rosa's Bakery",
        shop: "bakery",
        osm_type: "n",
        osm_id: 42,
        website: "rosasbakery.com",
        phone: "+1 512 555 0100",
      }),
    ]);

    expect(place).toMatchObject({
      id: "osm:node/42",
      source: "geoapify",
      name: "Rosa's Bakery",
      industry: "Bakery",
      website: "https://rosasbakery.com/",
      phone: "+1 512 555 0100",
    });
  });

  it("drops places that match no known industry", () => {
    expect(parseGeoapify([feature({ name: "Bench", amenity: "bench" })])).toEqual([]);
  });

  it("uses Geoapify's normalized fields when raw tags lack them", () => {
    const [place] = parseGeoapify([
      feature(
        { shop: "florist", osm_type: "w", osm_id: 7 },
        { name: "Petal", website: "https://petal.example", address_line2: "12 Elm St, Austin" }
      ),
    ]);

    expect(place.name).toBe("Petal");
    expect(place.website).toBe("https://petal.example/");
    expect(place.address).toBe("12 Elm St, Austin");
    expect(place.id).toBe("osm:way/7");
  });
});

describe("searchGeoapify", () => {
  const realFetch = global.fetch;

  beforeEach(() => {
    clearGeoapifyCache();
    process.env.GEOAPIFY_API_KEY = "test-key";
  });

  afterEach(() => {
    global.fetch = realFetch;
    delete process.env.GEOAPIFY_API_KEY;
  });

  const page = (count: number, start = 0) =>
    new Response(
      JSON.stringify({
        features: Array.from({ length: count }, (_, i) =>
          feature({ name: `Shop ${start + i}`, shop: "bakery", osm_type: "n", osm_id: start + i })
        ),
      }),
      { status: 200 }
    );

  const categoryOf = (call: unknown[]) => new URL(String(call[0])).searchParams.get("categories");

  it("asks for each category separately, because Geoapify drops everything when one in a combined request has no matches", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const category = new URL(url).searchParams.get("categories");
      return category === "catering" ? page(2) : category === "healthcare" ? page(1, 100) : page(0);
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const places = await searchGeoapify(AREA);

    const categories = fetchMock.mock.calls.map(categoryOf);
    expect(categories.every((c) => c && !c.includes(","))).toBe(true);
    expect(new Set(categories).size).toBe(categories.length);
    expect(places).toHaveLength(3);
  });

  it("merges a business listed under two categories only once", async () => {
    global.fetch = vi.fn(async () => page(2)) as unknown as typeof fetch;

    const places = await searchGeoapify(AREA);

    expect(places).toHaveLength(2);
  });

  it("pages within a category until a short page comes back", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const params = new URL(url).searchParams;
      if (params.get("categories") !== "catering") return page(0);
      return params.get("offset") === "0" ? page(500) : page(3, 500);
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const places = await searchGeoapify(AREA);

    expect(places).toHaveLength(503);
    const catering = fetchMock.mock.calls.filter((call) => categoryOf(call) === "catering");
    expect(catering).toHaveLength(2);
    expect(String(catering[1][0])).toContain("offset=500");
  });

  it("serves a repeat search from cache", async () => {
    const fetchMock = vi.fn(async () => page(2));
    global.fetch = fetchMock as unknown as typeof fetch;

    await searchGeoapify(AREA);
    const callsAfterFirst = fetchMock.mock.calls.length;
    await searchGeoapify(AREA);

    expect(fetchMock.mock.calls.length).toBe(callsAfterFirst);
  });

  it("raises a GeoapifyError on an HTTP failure", async () => {
    global.fetch = vi.fn(async () => new Response("bad key", { status: 401 })) as unknown as typeof fetch;

    await expect(searchGeoapify(AREA)).rejects.toThrow(GeoapifyError);
  });
});
