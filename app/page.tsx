"use client";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { AlertCircle, SearchX } from "lucide-react";
import SearchBar from "@/components/SearchBar";
import BusinessCard from "@/components/BusinessCard";
import SkeletonCard from "@/components/SkeletonCard";
import FilterBar from "@/components/FilterBar";
import StatsBar from "@/components/StatsBar";
import Hero from "@/components/Hero";
import SiteNav, { type NavLink } from "@/components/SiteNav";
import SiteFooter from "@/components/SiteFooter";
import { Business, FilterState, WebsiteScore } from "@/types";
import { STATUS_CONFIG } from "@/lib/websiteScorer";
import { exportToCSV } from "@/lib/exportCsv";

// Leaflet touches `window` on import, so the map only ever renders in the browser.
const LeadMap = dynamic(() => import("@/components/LeadMap"), {
  ssr: false,
  loading: () => <div className="w-full h-full bg-bg-card" />,
});

const CONTACTED_KEY = "leadhunter_contacted";

/**
 * Leads checked per batch. A city can hold thousands of businesses, and checking one
 * means fetching its site or probing domains for it, so only the most promising batch
 * is checked up front and the user asks for more.
 */
const BATCH_SIZE = 24;
/** Sites per /api/audit request, and how many requests run at once. */
const AUDIT_BATCH = 12;
const AUDIT_WORKERS = 2;
/** Businesses per /api/discover request, and how many requests run at once. */
const DISCOVER_BATCH = 8;
// Three workers clear one BATCH_SIZE of discovery in a single round.
const DISCOVER_WORKERS = 3;

interface DiscoverResult {
  website?: string;
  score: WebsiteScore;
}

const DISCOVER_FAILED: DiscoverResult = {
  score: {
    status: "NO_WEBSITE",
    score: 0,
    label: "No Website",
    reason: "No website in map data. The website search failed, so check by hand before pitching",
    issues: ["website search failed"],
  },
};

const AUDIT_FAILED: WebsiteScore = {
  status: "NEEDS_WORK",
  score: 50,
  label: "Needs Work",
  reason: "Could not complete the website audit",
  issues: ["audit failed"],
};

function loadContacted(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(CONTACTED_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw));
  } catch {
    return new Set();
  }
}

function saveContacted(ids: Set<string>) {
  try {
    localStorage.setItem(CONTACTED_KEY, JSON.stringify(Array.from(ids)));
  } catch {}
}

/** Descending comparator that always sorts records missing the value to the bottom. */
function byOptionalDesc(select: (b: Business) => number | undefined) {
  return (a: Business, b: Business) => {
    const left = select(a);
    const right = select(b);
    if (left === undefined && right === undefined) return 0;
    if (left === undefined) return 1;
    if (right === undefined) return -1;
    return right - left;
  };
}

/**
 * How promising a lead looks before any network check; lower is hotter. A business
 * known to have only a social profile is a confirmed lead. One with no website in the
 * map data usually has none at all. One with a listed site needs an audit to tell.
 */
function priorRank(b: Business): number {
  const { status } = b.websiteScore;
  if (status !== "PENDING") return STATUS_CONFIG[status].priority;
  return b.website ? 3 : 0.5;
}

function byPrior(a: Business, b: Business): number {
  return (
    priorRank(a) - priorRank(b) ||
    Number(Boolean(b.phone)) - Number(Boolean(a.phone)) ||
    a.name.localeCompare(b.name)
  );
}

/** Per-search state of the background check queue. */
interface CheckQueue {
  generation: number;
  countryCode?: string;
  claimed: Set<string>;
  audits: number;
  discovers: number;
}

const DEFAULT_FILTER: FilterState = {
  sort: "worst_website",
  hideContacted: false,
  statusFilter: "ALL",
  industry: "ALL",
  minReviews: 0,
};

const SOURCE_LABELS: Record<string, string> = {
  mock: "Demo data",
  osm: "OpenStreetMap",
  geoapify: "OpenStreetMap via Geoapify",
};

export default function HomePage() {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterState>(DEFAULT_FILTER);
  // Live search is the default. Demo mode is a fallback for browsing the UI offline.
  const [mockMode, setMockMode] = useState(false);
  const [contacted, setContacted] = useState<Set<string>>(new Set());
  const [searchedCity, setSearchedCity] = useState<string | null>(null);
  const [areaName, setAreaName] = useState<string | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [webSearch, setWebSearch] = useState<{ enabled: boolean; remaining?: number }>({
    enabled: false,
  });
  const [searchKey, setSearchKey] = useState("0");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Leads the user has asked to see. Only these are checked and listed.
  const [loadedIds, setLoadedIds] = useState<Set<string>>(new Set());

  // Bumped on every search so stale audit workers from a previous search stop.
  const searchGeneration = useRef(0);
  // Set when a map click should scroll the list to the matching card.
  const scrollToSelected = useRef(false);

  useEffect(() => {
    setContacted(loadContacted());
  }, []);

  const toggleContacted = useCallback((id: string) => {
    setContacted((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      saveContacted(next);
      return next;
    });
  }, []);

  const businessesWithContacted = useMemo(
    () => businesses.map((b) => ({ ...b, contacted: contacted.has(b.id) })),
    [businesses, contacted]
  );

  const industries = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of businessesWithContacted) {
      counts.set(b.industry, (counts.get(b.industry) ?? 0) + 1);
    }
    return Array.from(counts, ([label, count]) => ({ label, count })).sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label)
    );
  }, [businessesWithContacted]);

  // Every lead matching the industry and contacted filters, checked or not. The status
  // filter is left out because an unchecked lead's status is not known yet.
  const pool = useMemo(() => {
    let result = businessesWithContacted;
    if (filter.industry !== "ALL") {
      result = result.filter((b) => b.industry === filter.industry);
    }
    if (filter.hideContacted) {
      result = result.filter((b) => !b.contacted);
    }
    return result;
  }, [businessesWithContacted, filter.industry, filter.hideContacted]);

  const unloaded = useMemo(
    () => pool.filter((b) => !loadedIds.has(b.id)).sort(byPrior),
    [pool, loadedIds]
  );

  const mapBusinesses = useMemo(
    () =>
      filter.statusFilter === "ALL"
        ? pool
        : pool.filter((b) => b.websiteScore.status === filter.statusFilter),
    [pool, filter.statusFilter]
  );

  const filteredBusinesses = useMemo(() => {
    const result = mapBusinesses.filter((b) => loadedIds.has(b.id));

    switch (filter.sort) {
      case "worst_website":
        result.sort(
          (a, b) =>
            STATUS_CONFIG[a.websiteScore.status].priority -
              STATUS_CONFIG[b.websiteScore.status].priority ||
            a.websiteScore.score - b.websiteScore.score ||
            byPrior(a, b)
        );
        break;
      // OpenStreetMap has no ratings or review counts. Rather than treating a missing
      // value as zero and scattering unknowns through the list, they sink to the end.
      case "most_reviews":
        result.sort(byOptionalDesc((b) => b.reviewCount));
        break;
      case "highest_rating":
        result.sort(byOptionalDesc((b) => b.rating));
        break;
      case "alphabetical":
        result.sort((a, b) => a.name.localeCompare(b.name));
        break;
    }

    return result;
  }, [mapBusinesses, loadedIds, filter.sort]);

  const loadMore = useCallback(
    (count: number) => {
      if (count <= 0 || unloaded.length === 0) return;
      setLoadedIds((prev) => {
        const next = new Set(prev);
        for (const b of unloaded.slice(0, count)) next.add(b.id);
        return next;
      });
    },
    [unloaded]
  );

  // Keep a full first batch loaded: after a search, and when a filter or a lead marked
  // as contacted leaves fewer than a batch in view.
  const loadedInPool = pool.length - unloaded.length;
  useEffect(() => {
    const target = Math.min(BATCH_SIZE, pool.length);
    if (loadedInPool < target) loadMore(target - loadedInPool);
  }, [loadedInPool, pool.length, loadMore]);

  // The check queue reads the latest loaded leads through a ref, in the order the user
  // is looking at them, so a new sort or filter reprioritizes what gets checked next.
  const workRef = useRef<Business[]>([]);
  workRef.current = filteredBusinesses.concat(
    businesses.filter((b) => loadedIds.has(b.id))
  );
  const queueRef = useRef<CheckQueue | null>(null);

  /** Claims up to `size` unchecked loaded leads with or without a listed website. */
  const nextBatch = useCallback(
    (queue: CheckQueue, size: number, wantsWebsite: boolean): Business[] => {
      const batch: Business[] = [];
      for (const b of workRef.current) {
        if (batch.length === size) break;
        if (b.websiteScore.status !== "PENDING" || Boolean(b.website) !== wantsWebsite) continue;
        if (queue.claimed.has(b.id)) continue;
        queue.claimed.add(b.id);
        batch.push(b);
      }
      return batch;
    },
    []
  );

  // Businesses the map data lists without a website. Before one is shown as a
  // no-website lead, the server checks the domains it would plausibly own.
  const discoverer = useCallback(
    async (queue: CheckQueue) => {
      const { generation, countryCode } = queue;
      while (searchGeneration.current === generation) {
        const batch = nextBatch(queue, DISCOVER_BATCH, false);
        if (batch.length === 0) return;

        let results: DiscoverResult[];
        try {
          const res = await fetch("/api/discover", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              countryCode,
              businesses: batch.map((b) => ({
                name: b.name,
                industry: b.industry,
                phone: b.phone,
                address: b.address,
                city: b.city,
              })),
            }),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          results = (await res.json()).results;
        } catch {
          results = batch.map(() => DISCOVER_FAILED);
        }

        if (searchGeneration.current !== generation) return;
        const byId = new Map(batch.map((b, i) => [b.id, results[i] ?? DISCOVER_FAILED]));
        setBusinesses((prev) =>
          prev.map((b) => {
            const found = byId.get(b.id);
            if (!found) return b;
            return found.website
              ? { ...b, website: found.website, websiteDiscovered: true, websiteScore: found.score }
              : { ...b, websiteScore: found.score };
          })
        );
      }
    },
    [nextBatch]
  );

  // Businesses with a website: fetch and score it.
  const auditor = useCallback(
    async (queue: CheckQueue) => {
      const { generation } = queue;
      while (searchGeneration.current === generation) {
        const batch = nextBatch(queue, AUDIT_BATCH, true);
        if (batch.length === 0) return;

        let scores: WebsiteScore[];
        try {
          const res = await fetch("/api/audit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ urls: batch.map((b) => b.website) }),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          scores = (await res.json()).scores;
        } catch {
          scores = batch.map(() => AUDIT_FAILED);
        }

        if (searchGeneration.current !== generation) return;
        const byId = new Map(batch.map((b, i) => [b.id, scores[i] ?? AUDIT_FAILED]));
        setBusinesses((prev) =>
          prev.map((b) => (byId.has(b.id) ? { ...b, websiteScore: byId.get(b.id)! } : b))
        );
      }
    },
    [nextBatch]
  );

  /** Tops the queue up to its worker limits. Idle workers exit; this restarts them. */
  const pump = useCallback(() => {
    const queue = queueRef.current;
    if (!queue || queue.generation !== searchGeneration.current) return;
    while (queue.audits < AUDIT_WORKERS) {
      queue.audits++;
      void auditor(queue).finally(() => queue.audits--);
    }
    while (queue.discovers < DISCOVER_WORKERS) {
      queue.discovers++;
      void discoverer(queue).finally(() => queue.discovers--);
    }
  }, [auditor, discoverer]);

  useEffect(() => {
    pump();
  }, [loadedIds, pump]);

  /**
   * Spends one free web search on a lead the domain check could not place. Returns an
   * error message to show on the card, or null when the lead was updated.
   */
  const searchWebsite = useCallback(async (business: Business): Promise<string | null> => {
    try {
      const res = await fetch("/api/search-website", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: business.name,
          industry: business.industry,
          phone: business.phone,
          address: business.address,
          city: business.city,
        }),
      });
      const data = await res.json();
      if (typeof data.remaining === "number") {
        setWebSearch((prev) => ({ ...prev, remaining: data.remaining }));
      }
      if (!res.ok) return data.error ?? "The web search failed";

      setBusinesses((prev) =>
        prev.map((b) =>
          b.id !== business.id
            ? b
            : data.website
            ? { ...b, website: data.website, websiteDiscovered: true, websiteScore: data.score }
            : { ...b, websiteScore: data.score }
        )
      );
      return null;
    } catch {
      return "The web search failed. Try again in a moment";
    }
  }, []);

  const handleSearch = useCallback(
    async (city: string, isMock: boolean) => {
      const generation = ++searchGeneration.current;
      setLoading(true);
      setError(null);
      setSearchedCity(isMock ? "Austin, TX" : city);
      setAreaName(null);
      setSelectedId(null);
      setFilter(DEFAULT_FILTER);
      setLoadedIds(new Set());
      queueRef.current = null;

      try {
        const params = new URLSearchParams({ city });
        if (isMock) params.set("mock", "true");

        const res = await fetch(`/api/search?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to fetch results");
        if (searchGeneration.current !== generation) return;

        setBusinesses(data.businesses ?? []);
        setSource(data.source);
        setWebSearch(data.webSearch ?? { enabled: false });
        setAreaName(data.area ?? null);
        setSearchKey(String(generation));
        queueRef.current = {
          generation,
          countryCode: data.countryCode,
          claimed: new Set(),
          audits: 0,
          discovers: 0,
        };
      } catch (err) {
        if (searchGeneration.current !== generation) return;
        setError(err instanceof Error ? err.message : "Something went wrong");
        setBusinesses([]);
      } finally {
        if (searchGeneration.current === generation) setLoading(false);
      }
    },
    []
  );

  const handleExport = useCallback(() => {
    exportToCSV(filteredBusinesses, `leadhunter-${searchedCity ?? "results"}.csv`);
  }, [filteredBusinesses, searchedCity]);

  const handleFilterChange = useCallback((next: FilterState) => {
    setFilter(next);
  }, []);

  // A map click selects the lead, and loads it into the list if it was not checked yet.
  const selectFromMap = useCallback((id: string) => {
    setLoadedIds((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
    scrollToSelected.current = true;
    setSelectedId(id);
  }, []);

  useEffect(() => {
    if (!selectedId || !scrollToSelected.current) return;
    scrollToSelected.current = false;
    document
      .getElementById(`lead-${selectedId}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [selectedId, loadedIds]);

  const contactedCount = useMemo(
    () => businessesWithContacted.filter((b) => b.contacted).length,
    [businessesWithContacted]
  );

  const hasSearched = searchedCity !== null;
  const notChecked = useMemo(
    () =>
      businesses.filter((b) => b.websiteScore.status === "PENDING" && !loadedIds.has(b.id))
        .length,
    [businesses, loadedIds]
  );

  const statusCounts = useMemo(() => {
    const counts: Partial<Record<FilterState["statusFilter"], number>> = { ALL: pool.length };
    for (const b of pool) {
      const status = b.websiteScore.status;
      counts[status] = (counts[status] ?? 0) + 1;
    }
    return counts;
  }, [pool]);

  const compactHero = hasSearched || loading;
  const navLinks: NavLink[] = compactHero
    ? [
        { href: "#search", label: "Search" },
        { href: "#leads", label: "Leads" },
        { href: "#lead-map", label: "Map" },
      ]
    : [
        { href: "#example", label: "Example audit" },
        { href: "#how", label: "How it works" },
      ];

  return (
    <div id="top" className="min-h-screen flex flex-col">
      <SiteNav links={navLinks} />

      <main id="main" tabIndex={-1} className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-8 pt-10 sm:pt-14 pb-20 space-y-10 focus:outline-none">
        <Hero
          compact={compactHero}
          search={
            <SearchBar
              onSearch={handleSearch}
              loading={loading}
              mockMode={mockMode}
              onToggleMock={() => setMockMode((v) => !v)}
            />
          }
        />

        {loading && (
          <section className="space-y-5 animate-fade" aria-busy="true" aria-label="Loading results">
            <p className="text-caption text-fg-secondary">
              Looking up every business in {searchedCity}. A large city can take a minute
              or two.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
          </section>
        )}

        {error && !loading && (
          <div className="flex flex-col items-center gap-4 py-16 text-center animate-enter">
            <div className="w-10 h-10 bg-bg-raised border border-line rounded-xl flex items-center justify-center">
              <AlertCircle size={18} strokeWidth={1.5} className="text-negative" />
            </div>
            <div className="space-y-1">
              <h2 className="text-[15px] font-medium text-fg">Search failed</h2>
              <p className="text-caption text-fg-secondary max-w-md">{error}</p>
              <p className="text-caption text-fg-muted pt-2">
                Turn on Demo data to browse sample leads in the meantime
              </p>
            </div>
          </div>
        )}

        {!loading && !error && hasSearched && businesses.length === 0 && (
          <div className="flex flex-col items-center gap-4 py-16 text-center animate-enter">
            <div className="w-10 h-10 bg-bg-raised border border-line rounded-xl flex items-center justify-center">
              <SearchX size={18} strokeWidth={1.5} className="text-fg-muted" />
            </div>
            <div className="space-y-1">
              <h2 className="text-[15px] font-medium text-fg">No businesses found</h2>
              <p className="text-caption text-fg-secondary max-w-md">
                Nothing is mapped in {searchedCity} yet. Try the nearest larger city.
              </p>
            </div>
          </div>
        )}

        {!loading && !error && businessesWithContacted.length > 0 && (
          <section id="leads" className="space-y-6 animate-enter scroll-mt-20">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="text-2xl font-medium text-fg">Leads in {searchedCity}</h2>
              <span className="text-meta font-mono text-fg-muted">
                {[areaName, source && (SOURCE_LABELS[source] ?? source)]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>

            <StatsBar businesses={businessesWithContacted} notChecked={notChecked} />

            <FilterBar
              filter={filter}
              onChange={handleFilterChange}
              total={businessesWithContacted.length}
              shown={filteredBusinesses.length}
              contactedCount={contactedCount}
              onExport={handleExport}
              industries={industries}
              statusCounts={statusCounts}
            />

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
              <div id="lead-map" className="scroll-mt-20 isolate xl:order-2 xl:sticky xl:top-[72px] h-[360px] xl:h-[calc(100vh-96px)] rounded-xl overflow-hidden border border-line bg-bg-card">
                <LeadMap
                  businesses={mapBusinesses}
                  selectedId={selectedId}
                  onSelect={selectFromMap}
                  searchKey={searchKey}
                />
              </div>

              <div className="xl:order-1 space-y-4">
                {filteredBusinesses.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 py-12 text-center">
                    <p className="text-caption text-fg-secondary">No leads match these filters</p>
                    <button
                      onClick={() => handleFilterChange(DEFAULT_FILTER)}
                      className="text-caption text-fg underline underline-offset-4 decoration-fg-muted hover:decoration-fg transition-colors duration-150 ease-out"
                    >
                      Clear filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {filteredBusinesses.map((business) => (
                      <BusinessCard
                        key={business.id}
                        business={business}
                        onToggleContacted={toggleContacted}
                        selected={business.id === selectedId}
                        onSelect={setSelectedId}
                        webSearchesLeft={webSearch.enabled ? webSearch.remaining ?? 0 : undefined}
                        onSearchWebsite={searchWebsite}
                      />
                    ))}
                  </div>
                )}

                {unloaded.length > 0 && (
                  <button
                    onClick={() => loadMore(BATCH_SIZE)}
                    className="w-full h-10 rounded-lg border border-line bg-bg-card text-caption text-fg-secondary hover:text-fg hover:border-line-strong transition-colors duration-150 ease-out"
                  >
                    Check next {Math.min(BATCH_SIZE, unloaded.length)} leads
                    <span className="text-fg-muted">
                      {" "}
                      · {unloaded.length.toLocaleString()} not checked yet
                    </span>
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

      </main>

      <SiteFooter links={navLinks} />
    </div>
  );
}
