/**
 * The industries LeadHunter knows about, as OpenStreetMap tag filters.
 *
 * OSM has no single "category" field — a barbershop is `craft=barber`, a plumber is
 * `craft=plumber`, a dentist is `amenity=dentist`. A city search asks for every tag in
 * this table at once, then `classifyIndustry` turns each result's tags back into one
 * industry label, which is what the industry filter in the UI works on.
 */

/** Tags within one filter are AND-ed. Separate filters are OR-ed. */
export type TagFilter = Record<string, string>;

interface IndustryDefinition {
  label: string;
  filters: TagFilter[];
}

const INDUSTRIES: IndustryDefinition[] = [
  {
    label: "Barbershop",
    filters: [{ craft: "barber" }, { shop: "hairdresser", hairdresser: "barber" }],
  },
  {
    label: "Hair Salon",
    filters: [{ shop: "hairdresser" }, { shop: "beauty" }],
  },
  {
    label: "Nail Salon",
    filters: [{ shop: "beauty", beauty: "nails" }, { shop: "nail_salon" }],
  },
  {
    label: "Bakery",
    filters: [{ shop: "bakery" }, { shop: "pastry" }],
  },
  {
    label: "Restaurant",
    filters: [{ amenity: "restaurant" }],
  },
  {
    label: "Pizza",
    filters: [
      { amenity: "restaurant", cuisine: "pizza" },
      { amenity: "fast_food", cuisine: "pizza" },
    ],
  },
  {
    label: "Cafe",
    filters: [{ amenity: "cafe" }, { shop: "coffee" }],
  },
  {
    label: "Bar",
    filters: [{ amenity: "bar" }, { amenity: "pub" }],
  },
  {
    label: "Plumber",
    filters: [{ craft: "plumber" }, { shop: "plumbing" }],
  },
  {
    label: "Electrician",
    filters: [{ craft: "electrician" }, { shop: "electrical" }],
  },
  {
    label: "HVAC",
    filters: [
      { craft: "hvac" },
      { craft: "heating_engineer" },
      { shop: "hvac" },
    ],
  },
  {
    label: "Roofing",
    filters: [{ craft: "roofer" }],
  },
  {
    label: "Painting",
    filters: [{ craft: "painter" }],
  },
  {
    label: "Landscaping",
    filters: [
      { craft: "gardener" },
      { shop: "garden_centre" },
      { landuse: "plant_nursery" },
    ],
  },
  {
    label: "Cleaning Service",
    filters: [{ craft: "cleaning" }, { office: "cleaning" }],
  },
  {
    label: "Dry Cleaner",
    filters: [{ shop: "dry_cleaning" }, { shop: "laundry" }],
  },
  {
    label: "Locksmith",
    filters: [{ craft: "locksmith" }, { shop: "locksmith" }],
  },
  {
    label: "Auto Repair",
    filters: [{ shop: "car_repair" }, { shop: "tyres" }],
  },
  {
    label: "Car Dealer",
    filters: [{ shop: "car" }],
  },
  {
    label: "Gym",
    filters: [{ leisure: "fitness_centre" }, { leisure: "sports_centre" }],
  },
  {
    label: "Dentist",
    filters: [{ amenity: "dentist" }, { healthcare: "dentist" }],
  },
  {
    label: "Veterinarian",
    filters: [{ amenity: "veterinary" }, { healthcare: "veterinary" }],
  },
  {
    label: "Chiropractor",
    filters: [{ healthcare: "chiropractor" }],
  },
  {
    label: "Physical Therapy",
    filters: [{ healthcare: "physiotherapist" }],
  },
  {
    label: "Optometrist",
    filters: [{ shop: "optician" }, { healthcare: "optometrist" }],
  },
  {
    label: "Pharmacy",
    filters: [{ amenity: "pharmacy" }, { healthcare: "pharmacy" }],
  },
  {
    label: "Doctor",
    filters: [{ amenity: "doctors" }, { healthcare: "doctor" }],
  },
  {
    label: "Daycare",
    filters: [{ amenity: "childcare" }, { amenity: "kindergarten" }],
  },
  {
    label: "Law Firm",
    filters: [{ office: "lawyer" }],
  },
  {
    label: "Accounting",
    filters: [{ office: "accountant" }, { office: "tax_advisor" }],
  },
  {
    label: "Real Estate",
    filters: [{ office: "estate_agent" }],
  },
  {
    label: "Insurance",
    filters: [{ office: "insurance" }],
  },
  {
    label: "Florist",
    filters: [{ shop: "florist" }],
  },
  {
    label: "Jewelry Store",
    filters: [{ shop: "jewelry" }, { craft: "jeweller" }],
  },
  {
    label: "Furniture Store",
    filters: [{ shop: "furniture" }, { shop: "interior_decoration" }],
  },
  {
    label: "Hotel",
    filters: [{ tourism: "hotel" }, { tourism: "motel" }, { tourism: "guest_house" }],
  },
  {
    label: "Photographer",
    filters: [{ craft: "photographer" }, { shop: "photo" }],
  },
  {
    label: "Tattoo Studio",
    filters: [{ shop: "tattoo" }],
  },
  {
    label: "Pet Store",
    filters: [{ shop: "pet" }, { shop: "pet_grooming" }],
  },
  {
    label: "Butcher",
    filters: [{ shop: "butcher" }],
  },
  {
    label: "Grocery Store",
    filters: [{ shop: "supermarket" }, { shop: "convenience" }, { shop: "greengrocer" }],
  },
  {
    label: "Hardware Store",
    filters: [{ shop: "hardware" }, { shop: "doityourself" }],
  },
  {
    label: "Carpenter",
    filters: [{ craft: "carpenter" }, { craft: "joiner" }],
  },
  {
    label: "Bicycle Shop",
    filters: [{ shop: "bicycle" }],
  },
];

/** Every industry label, alphabetical. */
export const INDUSTRY_OPTIONS: string[] = INDUSTRIES.map((i) => i.label).sort(
  (a, b) => a.localeCompare(b)
);

/**
 * All tag values to search, grouped by key: { shop: ["bakery", ...], craft: [...] }.
 *
 * Only the first tag of each filter is used to search. Extra tags in a filter
 * (`cuisine=pizza`, `beauty=nails`) narrow classification, not the search, so the
 * broader parent tag is always fetched.
 */
export const SEARCH_TAGS: Record<string, string[]> = (() => {
  const byKey = new Map<string, Set<string>>();
  for (const industry of INDUSTRIES) {
    for (const filter of industry.filters) {
      const [key, value] = Object.entries(filter)[0];
      if (!byKey.has(key)) byKey.set(key, new Set());
      byKey.get(key)!.add(value);
    }
  }
  return Object.fromEntries(
    Array.from(byKey, ([key, values]) => [key, Array.from(values).sort()])
  );
})();

/**
 * Turns a place's OSM tags into one industry label, or undefined when it matches none.
 *
 * The most specific matching filter wins, so `amenity=restaurant + cuisine=pizza` is
 * Pizza rather than Restaurant. Ties go to whichever industry is listed first.
 */
export function classifyIndustry(
  tags: Record<string, string>,
  name = ""
): string | undefined {
  let best: { label: string; specificity: number } | undefined;

  for (const industry of INDUSTRIES) {
    for (const filter of industry.filters) {
      const entries = Object.entries(filter);
      if (!entries.every(([key, value]) => tags[key] === value)) continue;
      if (!best || entries.length > best.specificity) {
        best = { label: industry.label, specificity: entries.length };
      }
    }
  }

  // Barbers are usually mapped as plain hairdressers; the name gives them away.
  if (best?.label === "Hair Salon" && /barber/i.test(name)) return "Barbershop";

  return best?.label;
}
