// Each listed pack's npm downloads (decided by the maintainer, 2026-12-02): how much it is used, which a list shows and
// sorts by. This index's own keys in `packs.json`, `downloads` on a pack and `downloadsCounted`, which the companion
// doesn't define (a client ignores them). npm's counts include CI and mirrors: a trend, not a count of people.

/** A pack's downloads over the last week and the last month. */
export interface Downloads {
  week: number;
  month: number;
}

/** npm's public downloads API. */
export const NPM_DOWNLOADS = "https://api.npmjs.org/";

/** How often the counts are fetched again: npm counts once a day. */
const DAY = 24 * 60 * 60 * 1000;

/** Whether counts made at `counted` are a day old at `now`, or there are none. */
export const countsDue = (counted: string | undefined, now: string): boolean => counted === undefined || Date.parse(now) - Date.parse(counted) >= DAY;

/**
 * `name`'s downloads, from the downloads API at `api` (ending in `/`).
 *
 * @throws Error when the API doesn't answer with a count.
 */
export async function downloadsOf(name: string, api: string, fetch: typeof globalThis.fetch): Promise<Downloads> {
  const count = async (period: "last-week" | "last-month"): Promise<number> => {
    const response = await fetch(`${api}downloads/point/${period}/${name}`);
    if (!response.ok) throw new Error(`npm's downloads API answered ${String(response.status)}`);
    const { downloads } = (await response.json()) as { downloads?: unknown };
    if (typeof downloads !== "number") throw new Error("npm's downloads API gave no count");
    return downloads;
  };
  return { week: await count("last-week"), month: await count("last-month") };
}

/** The counts a run writes, and the packs whose count it kept from the last one, with why. */
export interface DownloadReport {
  counts: Map<string, Downloads>;
  /** When they were counted. */
  counted: string | undefined;
  kept: { pack: string; reason: string }[];
}

/**
 * The downloads of each of `names`: the `last` ones until they are a day old at `now`, then fetched again, one that
 * fails kept from `last`, with why.
 */
export async function countDownloads(names: readonly string[], last: { counts: ReadonlyMap<string, Downloads>; counted: string | undefined }, api: string, fetch: typeof globalThis.fetch, now: string): Promise<DownloadReport> {
  if (!countsDue(last.counted, now)) return { counts: new Map([...last.counts].filter(([name]) => names.includes(name))), counted: last.counted, kept: [] };
  const counts = new Map<string, Downloads>();
  const kept: DownloadReport["kept"] = [];
  for (const name of names) {
    try {
      counts.set(name, await downloadsOf(name, api, fetch));
    } catch (error) {
      const before = last.counts.get(name);
      if (before !== undefined) counts.set(name, before);
      kept.push({ pack: name, reason: (error as Error).message });
    }
  }
  return { counts, counted: now, kept };
}
