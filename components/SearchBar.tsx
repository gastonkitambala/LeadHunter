"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Search, MapPin, FlaskConical } from "lucide-react";
import clsx from "clsx";

interface PlaceSuggestion {
  id: string;
  name: string;
  detail: string;
  label: string;
}

const SUGGEST_DEBOUNCE_MS = 200;
const MIN_QUERY_LENGTH = 2;

interface SearchBarProps {
  onSearch: (city: string, mock: boolean) => void;
  loading: boolean;
  mockMode: boolean;
  onToggleMock: () => void;
}

export default function SearchBar({
  onSearch,
  loading,
  mockMode,
  onToggleMock,
}: SearchBarProps) {
  const [city, setCity] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // The query the current suggestions answer, and whether a newer one is in flight.
  const [answered, setAnswered] = useState("");
  const [fetching, setFetching] = useState(false);
  // Set when the text came from picking a suggestion, so it doesn't re-query itself.
  const skipFetch = useRef(false);
  const listId = useId();
  // Demo data ignores the city, so it needs no input to run.
  const canSearch = !loading && (mockMode || city.trim().length > 0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (skipFetch.current) {
      skipFetch.current = false;
      setFetching(false);
      return;
    }
    const q = city.trim();
    if (q.length < MIN_QUERY_LENGTH) {
      setSuggestions([]);
      setAnswered("");
      setFetching(false);
      return;
    }

    const controller = new AbortController();
    setFetching(true);
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q, lang: navigator.language });
        const res = await fetch(`/api/places?${params}`, { signal: controller.signal });
        const data = (await res.json()) as { suggestions?: PlaceSuggestion[] };
        setSuggestions(data.suggestions ?? []);
        setAnswered(q);
        setActive(-1);
        setFetching(false);
      } catch {
        // Aborted by a newer keystroke (which owns the spinner now), or offline.
        if (!controller.signal.aborted) setFetching(false);
      }
    }, SUGGEST_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [city]);

  const typed = city.trim();
  const noMatches =
    !fetching && typed.length >= MIN_QUERY_LENGTH && answered === typed && suggestions.length === 0;
  const showList = open && (suggestions.length > 0 || noMatches);

  const choose = (s: PlaceSuggestion) => {
    skipFetch.current = true;
    setCity(s.label);
    setOpen(false);
    setActive(-1);
    if (!loading) onSearch(s.label, mockMode);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (suggestions.length === 0) return;
      e.preventDefault();
      setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      // Cycle through -1 (the typed text) and each suggestion.
      const slots = suggestions.length + 1;
      setActive((i) => ((i + 1 + step + slots) % slots) - 1);
    } else if (e.key === "Enter" && showList && active >= 0 && suggestions[active]) {
      e.preventDefault();
      choose(suggestions[active]);
    } else if (e.key === "Escape" && showList) {
      e.preventDefault();
      setOpen(false);
      setActive(-1);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // An empty submit puts the caret where the city goes instead of doing nothing.
    if (!canSearch) {
      if (!loading) inputRef.current?.focus();
      return;
    }
    setOpen(false);
    onSearch(city.trim(), mockMode);
  };

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <label htmlFor="city" className="block text-caption text-fg-secondary mb-2">
        City
      </label>
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <MapPin
            size={16}
            strokeWidth={1.5}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted pointer-events-none"
          />
          <input
            id="city"
            ref={inputRef}
            type="text"
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={handleKeyDown}
            placeholder="Austin, TX"
            autoComplete="off"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showList}
            aria-controls={listId}
            aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
            className={clsx(
              "w-full h-10 bg-bg-raised border border-line rounded-lg pl-10 pr-4",
              "text-body text-fg placeholder:text-fg-muted",
              "hover:border-line-strong focus:outline-none focus:border-accent/60",
              "transition-colors duration-150 ease-out"
            )}
          />
          {fetching && open && (
            <span
              aria-hidden
              className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 border-2 border-fg-muted/30 border-t-fg-muted rounded-full animate-spin"
            />
          )}

          {showList && (
            <ul
              id={listId}
              role="listbox"
              className="absolute z-50 left-0 right-0 top-full mt-1 py-1 bg-bg-raised border border-line-strong rounded-lg shadow-float overflow-hidden"
            >
              {suggestions.map((s, i) => (
                <li
                  key={s.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  // mousedown, not click: click fires after the input's blur closes the list.
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(s);
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={clsx(
                    "flex items-center gap-3 px-3 py-2 cursor-pointer",
                    i === active ? "bg-bg-hover" : ""
                  )}
                >
                  <MapPin size={14} strokeWidth={1.5} className="shrink-0 text-fg-muted" />
                  <span className="min-w-0 truncate text-body text-fg-secondary">
                    <Highlight text={s.name} query={typed} />
                    {s.detail && (
                      <span className="ml-2 text-caption text-fg-muted">{s.detail}</span>
                    )}
                  </span>
                </li>
              ))}
              {noMatches && (
                <li role="presentation" className="px-3 py-2 text-caption text-fg-muted">
                  No towns or cities match &ldquo;{typed}&rdquo;. You can still search it.
                </li>
              )}
            </ul>
          )}
        </div>

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={loading}
            className={clsx(
              "btn-sweep flex-1 sm:flex-none h-10 px-5 rounded-lg flex items-center justify-center gap-2",
              "text-body font-medium bg-accent text-accent-ink shadow-button",
              "active:scale-[0.98]",
              "disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100",
              "transition-[background-color,transform,opacity] duration-150 ease-out"
            )}
          >
            {loading ? (
              <>
                <span className="inline-block w-4 h-4 border-2 border-accent-ink/30 border-t-accent-ink rounded-full animate-spin" />
                Searching
              </>
            ) : (
              <>
                <Search size={16} strokeWidth={1.5} />
                Find leads
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleMock}
            aria-pressed={mockMode}
            title="Use sample leads instead of a live search"
            className={clsx(
              "h-10 px-3 rounded-lg border flex items-center gap-2 text-body",
              "transition-colors duration-150 ease-out",
              mockMode
                ? "bg-bg-hover border-line-strong text-fg shadow-highlight"
                : "bg-bg-raised border-line text-fg-secondary hover:text-fg hover:border-line-strong"
            )}
          >
            <FlaskConical size={16} strokeWidth={1.5} />
            Demo data
          </button>
        </div>
      </div>

      {mockMode && (
        <p className="mt-3 text-caption text-fg-muted">
          Demo data is on. Searches return sample leads in Austin instead of live results.
        </p>
      )}
    </form>
  );
}

/** Bolds the part of a place name that matches what was typed. */
function Highlight({ text, query }: { text: string; query: string }) {
  // Compare without accents so "montreal" still marks "Montréal".
  const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const first = query.split(",")[0].trim();
  const folded = fold(text);
  const at = first ? folded.indexOf(fold(first)) : -1;
  // Folding can change length when a name has combining marks; skip highlighting then.
  if (at < 0 || folded.length !== text.length) return <>{text}</>;

  const end = at + first.length;
  return (
    <>
      {text.slice(0, at)}
      <span className="text-fg font-medium">{text.slice(at, end)}</span>
      {text.slice(end)}
    </>
  );
}
