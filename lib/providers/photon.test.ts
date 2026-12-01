import { afterEach, describe, expect, it, vi } from "vitest";
import { clearSuggestCache, pickLanguage, suggestPlaces, toSuggestions } from "./photon";

describe("pickLanguage", () => {
  it("keeps languages Photon supports and falls back to English", () => {
    expect(pickLanguage("fr-CA")).toBe("fr");
    expect(pickLanguage("it-IT")).toBe("en");
    expect(pickLanguage(null)).toBe("en");
  });
});

describe("toSuggestions", () => {
  it("builds a label Nominatim can resolve, with region context", () => {
    const [s] = toSuggestions([
      {
        properties: {
          osm_type: "R",
          osm_id: 199071,
          name: "Burlington",
          state: "Vermont",
          country: "United States",
        },
      },
    ]);
    expect(s).toEqual({
      id: "R199071",
      name: "Burlington",
      detail: "Vermont, United States",
      label: "Burlington, Vermont, United States",
    });
  });

  it("includes the parent city for suburbs", () => {
    const [s] = toSuggestions([
      {
        properties: {
          name: "Stittsville",
          city: "Ottawa",
          state: "Ontario",
          country: "Canada",
        },
      },
    ]);
    expect(s.label).toBe("Stittsville, Ottawa, Ontario, Canada");
  });

  it("drops nameless features and duplicate labels", () => {
    const props = { name: "Austin", state: "Texas", country: "United States" };
    const out = toSuggestions([
      { properties: { ...props, osm_type: "N", osm_id: 1 } },
      { properties: {} },
      { properties: { ...props, osm_type: "R", osm_id: 2 } },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe("N1");
  });
});

describe("suggestPlaces", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    clearSuggestCache();
  });

  it("skips the network for queries that are too short", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await suggestPlaces(" a ")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("restricts to settlements and caches by normalised query", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ features: [{ properties: { name: "Austin" } }] }))
    );
    vi.stubGlobal("fetch", fetchMock);

    await suggestPlaces("Aus");
    await suggestPlaces("  aus ");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.getAll("osm_tag")).toContain("place:city");
    expect(url.searchParams.get("q")).toBe("aus");
    expect(url.searchParams.get("lang")).toBe("en");
  });
});
