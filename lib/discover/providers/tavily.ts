import { SearchProviderError, WebsiteSearchProvider } from "./types";

/**
 * Tavily web search. The free plan gives 1,000 credits a month with no card on file,
 * so it can never bill; once the credits are gone it simply refuses requests. A basic
 * search costs one credit. https://docs.tavily.com/api-reference/endpoint/search
 */

const TAVILY_URL = "https://api.tavily.com/search";
const REQUEST_TIMEOUT_MS = 15_000;
const FREE_MONTHLY_CREDITS = 1000;

export function createTavilyProvider(
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
  monthlyLimit = FREE_MONTHLY_CREDITS
): WebsiteSearchProvider {
  return {
    id: "tavily",
    label: "Tavily",
    monthlyLimit,
    async search(query) {
      let response: Response;
      try {
        response = await fetchImpl(TAVILY_URL, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            query,
            search_depth: "basic",
            max_results: 8,
            include_answer: false,
            include_raw_content: false,
            include_images: false,
          }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (error) {
        throw new SearchProviderError(`Tavily request failed: ${String(error)}`, "upstream");
      }

      // 432 and 433 are Tavily's plan and pay-as-you-go limit responses.
      if (response.status === 432 || response.status === 433 || response.status === 429) {
        throw new SearchProviderError("Tavily's free monthly searches are used up", "quota");
      }
      if (response.status === 401 || response.status === 403) {
        throw new SearchProviderError("Tavily rejected the API key", "auth");
      }
      if (!response.ok) {
        throw new SearchProviderError(`Tavily returned HTTP ${response.status}`, "upstream");
      }

      const data = (await response.json().catch(() => ({}))) as {
        results?: { url?: unknown }[];
      };
      return (data.results ?? [])
        .map((result) => result.url)
        .filter((url): url is string => typeof url === "string");
    },
  };
}
