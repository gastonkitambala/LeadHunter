/**
 * A web search service used to find a business's own website.
 *
 * Kept deliberately small so another service can be added beside Tavily without touching
 * the rest of discovery. Google Places is the planned upgrade once there is budget: it
 * returns a listing's website directly, which would make it a provider whose results
 * are a single, already-attributed URL.
 */
export interface WebsiteSearchProvider {
  /** Stable id, used as the key for monthly usage counting. */
  id: string;
  /** Shown to the user, e.g. "Tavily". */
  label: string;
  /** Searches allowed per calendar month before the provider is left alone. */
  monthlyLimit: number;
  /** Returns result URLs, best first. Throws SearchProviderError on failure. */
  search(query: string): Promise<string[]>;
}

export class SearchProviderError extends Error {
  constructor(
    message: string,
    /** "quota" means the free allowance is used up; stop calling until next month. */
    readonly kind: "quota" | "auth" | "upstream"
  ) {
    super(message);
    this.name = "SearchProviderError";
  }
}
