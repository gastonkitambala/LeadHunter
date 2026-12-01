import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSearchQuery, ownSiteCandidates } from "./webSearch";
import { createUsageTracker } from "./usage";
import { createTavilyProvider } from "./providers/tavily";

describe("ownSiteCandidates", () => {
  it("drops directories, review sites and social networks", () => {
    const urls = ownSiteCandidates([
      "https://www.yelp.ca/biz/dr-roy-kang-ottawa",
      "https://www.facebook.com/kangdentistry",
      "https://ratemds.com/doctor-ratings/123/Dr-Roy-Kang",
      "https://www.yellowpages.ca/bus/Ontario/Stittsville/Roy-Kang/123.html",
      "https://www.kangdentistry.ca/contact-us/",
      "https://maps.google.com/?cid=1",
    ]);

    expect(urls).toEqual(["https://www.kangdentistry.ca/contact-us/"]);
  });

  it("keeps one URL per site and caps the list", () => {
    const urls = ownSiteCandidates([
      "https://a.example/one",
      "https://www.a.example/two",
      "https://b.example/",
      "https://c.example/",
      "https://d.example/",
      "https://e.example/",
    ]);

    expect(urls).toEqual([
      "https://a.example/one",
      "https://b.example/",
      "https://c.example/",
      "https://d.example/",
    ]);
  });

  it("does not block a real business whose domain merely contains a blocked name", () => {
    expect(
      ownSiteCandidates(["https://texmex.com/", "https://googleplumbing.ca/", "https://m.yelp.com/biz/x"])
    ).toEqual(["https://texmex.com/", "https://googleplumbing.ca/"]);
  });

  it("ignores junk that is not an http URL", () => {
    expect(ownSiteCandidates(["not a url", "ftp://x.example/", "mailto:a@b.c"])).toEqual([]);
  });
});

describe("buildSearchQuery", () => {
  it("quotes the name and adds the trade and street", () => {
    expect(
      buildSearchQuery({
        name: "Dr. Roy Kang",
        industry: "Dentist",
        address: "1347 Stittsville Main Street",
        city: "Ottawa",
      })
    ).toBe('"Dr. Roy Kang" Dentist 1347 Stittsville Main Street Ottawa');
  });

  it("does not repeat the city when the address is only the city", () => {
    expect(buildSearchQuery({ name: "Joe's", industry: "Pizza", address: "Ottawa", city: "Ottawa" })).toBe(
      '"Joe\'s" Pizza Ottawa'
    );
  });
});

describe("createUsageTracker", () => {
  let dir: string;
  afterEach(() => dir && rmSync(dir, { recursive: true, force: true }));

  it("counts searches per month, persists them, and stops at the limit", () => {
    dir = mkdtempSync(join(tmpdir(), "usage-"));
    const file = join(dir, "usage.json");
    const november = () => new Date("2026-11-10T12:00:00Z");

    const tracker = createUsageTracker(file, 2, november);
    expect(tracker.tryConsume("tavily")).toBe(true);
    expect(tracker.tryConsume("tavily")).toBe(true);
    expect(tracker.tryConsume("tavily")).toBe(false);
    expect(tracker.remaining("tavily")).toBe(0);

    // A restart must not hand out a fresh allowance.
    expect(createUsageTracker(file, 2, november).remaining("tavily")).toBe(0);

    const december = () => new Date("2026-12-01T00:00:01Z");
    expect(createUsageTracker(file, 2, december).remaining("tavily")).toBe(2);
  });

  it("can be marked exhausted when the provider says the quota is gone", () => {
    dir = mkdtempSync(join(tmpdir(), "usage-"));
    const tracker = createUsageTracker(join(dir, "usage.json"), 1000, () => new Date("2026-11-10"));
    tracker.markExhausted("tavily");
    expect(tracker.remaining("tavily")).toBe(0);
  });
});

describe("createTavilyProvider", () => {
  it("sends a basic one-credit search and returns result URLs", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ results: [{ url: "https://x.example/" }, { url: "https://y.example/" }] }))
    );
    const provider = createTavilyProvider("tvly-test", fetchMock as unknown as typeof fetch);

    const urls = await provider.search('"Dr. Roy Kang" Dentist Ottawa');

    expect(urls).toEqual(["https://x.example/", "https://y.example/"]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.tavily.com/search");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tvly-test");
    expect(JSON.parse(init.body as string)).toMatchObject({ search_depth: "basic", max_results: 8 });
  });

  it("reports an exhausted quota distinctly so the app stops asking", async () => {
    const provider = createTavilyProvider(
      "tvly-test",
      (async () => new Response("{}", { status: 432 })) as unknown as typeof fetch
    );
    await expect(provider.search("q")).rejects.toMatchObject({ kind: "quota" });
  });
});
