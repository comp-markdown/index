// `packs.json` and `names.json` (the registry companion, section 6.3), made from every entry: what a client reads first.

import type { Downloads } from "./downloads.ts";
import type { Entry } from "./entry.ts";
import { compareVersions } from "./semver.ts";

/** A pack as `packs.json` lists it. */
export interface ListedPack {
  name: string;
  builtIn?: true;
  category?: string;
  summary?: string;
  components: string[];
  preview?: string;
  versions: string[];
  /** This index's own key: its npm downloads, when counted. */
  downloads?: Downloads;
}

/** `packs.json`. */
export interface PacksList {
  format: 1;
  generated: string;
  /** This index's own key: when the packs' downloads were counted. */
  downloadsCounted?: string;
  packs: ListedPack[];
}

/** Each pack's downloads, and when they were counted. */
export interface DownloadCounts {
  counts: ReadonlyMap<string, Downloads>;
  counted: string | undefined;
}

/** `names.json`. */
export interface NamesList {
  format: 1;
  names: Record<string, string[]>;
}

/** A built-in first, then by name. */
const byBuiltInThenName = (a: { name: string; builtIn?: boolean }, b: { name: string; builtIn?: boolean }): number =>
  Number(b.builtIn === true) - Number(a.builtIn === true) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

/** A description's first line, which a list shows. */
const summaryOf = (description: string | undefined): string | undefined => description?.split("\n")[0]?.trim() || undefined;

/** Each pack's entries that aren't withdrawn, newest first; a pack with none is left out. */
function current(entries: readonly Entry[]): Entry[][] {
  const byPack = new Map<string, Entry[]>();
  for (const entry of entries) if (!entry.withdrawn) byPack.set(entry.name, [...(byPack.get(entry.name) ?? []), entry]);
  return [...byPack.values()].map((versions) => versions.sort((a, b) => compareVersions(b.version, a.version)));
}

/** `packs.json` of `entries`, written at `generated`, with each pack's `downloads` when counted. */
export function packsList(entries: readonly Entry[], generated: string, downloads?: DownloadCounts): PacksList {
  const packs = current(entries).map((versions): ListedPack => {
    const newest = versions[0] as Entry;
    const summary = summaryOf(newest.description);
    const counted = downloads?.counts.get(newest.name);
    return {
      name: newest.name,
      ...(newest.builtIn === true ? { builtIn: true as const } : {}),
      ...(newest.category === undefined ? {} : { category: newest.category }),
      ...(summary === undefined ? {} : { summary }),
      components: newest.components.map(({ name }) => name),
      ...(newest.preview === undefined ? {} : { preview: `packs/${newest.name}/${newest.version}/${newest.preview}` }),
      versions: versions.map(({ version }) => version),
      ...(counted === undefined ? {} : { downloads: counted }),
    };
  });
  return { format: 1, generated, ...(downloads?.counted === undefined ? {} : { downloadsCounted: downloads.counted }), packs: packs.sort(byBuiltInThenName) };
}

/** The downloads `packs.json` at `text` holds, and when they were counted; none without one. */
export function lastDownloads(text: string | undefined): DownloadCounts {
  if (text === undefined) return { counts: new Map(), counted: undefined };
  const list = JSON.parse(text) as Partial<PacksList>;
  const counts = new Map((list.packs ?? []).flatMap((pack) => (pack.downloads === undefined ? [] : [[pack.name, pack.downloads] as const])));
  return { counts, counted: list.downloadsCounted };
}

/** `names.json` of `entries`: each component name to the packs whose newest version gives it. */
export function namesList(entries: readonly Entry[]): NamesList {
  const names = new Map<string, Entry[]>();
  for (const [newest] of current(entries)) for (const { name } of newest?.components ?? []) names.set(name, [...(names.get(name) ?? []), newest as Entry]);
  const sorted = [...names.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return { format: 1, names: Object.fromEntries(sorted.map(([name, packs]) => [name, packs.sort(byBuiltInThenName).map((pack) => pack.name)])) };
}
