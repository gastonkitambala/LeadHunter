import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/**
 * Counts paid-for-by-quota searches per calendar month, on disk, so a server restart
 * cannot hand out a fresh allowance. The free plans in use cannot bill, but running
 * past the limit would make every later lookup fail for the rest of the month.
 */

type UsageFile = Record<string, { month: string; used: number; exhausted?: boolean }>;

export interface UsageTracker {
  /** Records one search if any are left this month. False means do not search. */
  tryConsume(providerId: string): boolean;
  remaining(providerId: string): number;
  /** The provider said its quota is gone, whatever our own count says. */
  markExhausted(providerId: string): void;
}

export function createUsageTracker(
  filePath: string,
  monthlyLimit: number,
  now: () => Date = () => new Date()
): UsageTracker {
  const month = () => now().toISOString().slice(0, 7);

  const read = (): UsageFile => {
    try {
      return JSON.parse(readFileSync(filePath, "utf8")) as UsageFile;
    } catch {
      return {};
    }
  };

  const write = (data: UsageFile) => {
    try {
      mkdirSync(dirname(filePath), { recursive: true });
      writeFileSync(filePath, JSON.stringify(data, null, 2));
    } catch (error) {
      console.warn("Could not save search usage:", error);
    }
  };

  const entry = (data: UsageFile, id: string) => {
    const current = data[id];
    return current && current.month === month() ? current : { month: month(), used: 0 };
  };

  const remaining = (id: string) => {
    const current = entry(read(), id);
    return current.exhausted ? 0 : Math.max(0, monthlyLimit - current.used);
  };

  return {
    remaining,
    tryConsume(id) {
      const data = read();
      const current = entry(data, id);
      if (current.exhausted || current.used >= monthlyLimit) return false;
      data[id] = { ...current, used: current.used + 1 };
      write(data);
      return true;
    },
    markExhausted(id) {
      const data = read();
      data[id] = { ...entry(data, id), exhausted: true };
      write(data);
    },
  };
}
