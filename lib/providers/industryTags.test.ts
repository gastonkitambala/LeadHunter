import { describe, expect, it } from "vitest";
import { classifyIndustry, INDUSTRY_OPTIONS, SEARCH_TAGS } from "./industryTags";

describe("classifyIndustry", () => {
  it("maps a plain tag to its industry", () => {
    expect(classifyIndustry({ shop: "bakery" })).toBe("Bakery");
    expect(classifyIndustry({ craft: "plumber" })).toBe("Plumber");
    expect(classifyIndustry({ amenity: "dentist" })).toBe("Dentist");
  });

  it("prefers the most specific matching filter", () => {
    expect(classifyIndustry({ amenity: "restaurant", cuisine: "pizza" })).toBe("Pizza");
    expect(classifyIndustry({ amenity: "restaurant", cuisine: "thai" })).toBe("Restaurant");
    expect(classifyIndustry({ shop: "beauty", beauty: "nails" })).toBe("Nail Salon");
    expect(classifyIndustry({ shop: "beauty" })).toBe("Hair Salon");
  });

  it("tells barbers apart from hair salons", () => {
    expect(classifyIndustry({ craft: "barber" })).toBe("Barbershop");
    expect(classifyIndustry({ shop: "hairdresser", hairdresser: "barber" })).toBe("Barbershop");
    expect(classifyIndustry({ shop: "hairdresser" }, "Eastside Barber Co")).toBe("Barbershop");
    expect(classifyIndustry({ shop: "hairdresser" }, "Salon Nine")).toBe("Hair Salon");
  });

  it("returns undefined for tags outside every industry", () => {
    expect(classifyIndustry({ amenity: "bench" })).toBeUndefined();
    expect(classifyIndustry({})).toBeUndefined();
  });
});

describe("SEARCH_TAGS", () => {
  it("covers the first tag of every industry filter", () => {
    expect(SEARCH_TAGS.shop).toContain("bakery");
    expect(SEARCH_TAGS.craft).toContain("barber");
    expect(SEARCH_TAGS.amenity).toContain("restaurant");
    expect(SEARCH_TAGS.office).toContain("lawyer");
  });

  it("searches the parent tag for narrowed filters, not the narrowing tag", () => {
    expect(SEARCH_TAGS.cuisine).toBeUndefined();
    expect(SEARCH_TAGS.beauty).toBeUndefined();
    expect(SEARCH_TAGS.shop).toContain("hairdresser");
  });

  it("lists each value once per key", () => {
    for (const values of Object.values(SEARCH_TAGS)) {
      expect(new Set(values).size).toBe(values.length);
    }
  });

  // Values go straight into an Overpass regex, so they must be plain identifiers.
  it("holds only regex-safe values", () => {
    for (const values of Object.values(SEARCH_TAGS)) {
      for (const value of values) expect(value).toMatch(/^[a-z_]+$/);
    }
  });
});

describe("INDUSTRY_OPTIONS", () => {
  it("is sorted and free of duplicates", () => {
    const sorted = [...INDUSTRY_OPTIONS].sort((a, b) => a.localeCompare(b));

    expect(INDUSTRY_OPTIONS).toEqual(sorted);
    expect(new Set(INDUSTRY_OPTIONS).size).toBe(INDUSTRY_OPTIONS.length);
  });
});
