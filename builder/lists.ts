// `packs.json` and `names.json` (the registry companion, section 6.3), made from every entry: what a client reads first.

import type { Downloads } from "./downloads.ts";
import { categoryOr, type Entry, type EntryComponent } from "./entry.ts";
import { compareVersions } from "./semver.ts";

/** A component as a list of components shows it, from `packs.json` alone (the companion, section 6.3). */
export interface ComponentSummary {
  name: string;
  summary?: string;
  /** Its own picture, a path under the root. */
  preview?: string;
  category?: string;
  /** The components meaningful only inside it (`tab` in `tabs`), which have no summary of their own. */
  parts?: string[];
  /** The components on its card (the entry's `cards`): kinds of it, which have no summary of their own. */
  also?: string[];
  keywords?: string[];
}

/** A function as `packs.json` summarises it (the companion, section 6.3). */
export interface FunctionSummary {
  name: string;
  /** The first line of its `doc`. */
  summary?: string;
}

/** A pack as `packs.json` lists it. */
export interface ListedPack {
  name: string;
  builtIn?: true;
  category?: string;
  summary?: string;
  components: string[];
  componentSummaries: ComponentSummary[];
  /** Its newest version's function names; absent when it exports none. */
  functions?: string[];
  functionSummaries?: FunctionSummary[];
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

/** How tools list a component (spec §7.3). */
interface Listing {
  parent?: string;
  category?: string;
  keywords?: string[];
}

/**
 * How `component`'s signature lists it; else what the component itself says, as the entries this index wrote for the
 * built-ins before signatures gave it do (entries never change).
 */
function listingOf(component: EntryComponent): { [Key in keyof Listing]-?: Listing[Key] | undefined } {
  const own = component as EntryComponent & Listing;
  const signature = (component.signature ?? {}) as Listing;
  return { parent: signature.parent ?? own.parent, category: signature.category ?? own.category, keywords: signature.keywords ?? own.keywords };
}

/** The packs' own keywords that say nothing of a component. */
const EVERY_PACK = new Set(["compmd", "compmd-pack"]);

/**
 * `entry`'s components as a list of components shows them: each with no parent and on no other's card, its parts and
 * the components on its card named on it, their keywords among its own.
 */
function componentSummaries(entry: Entry): ComponentSummary[] {
  const under = (path: string) => `packs/${entry.name}/${entry.version}/${path}`;
  const packKeywords = (entry.keywords ?? []).filter((keyword) => !EVERY_PACK.has(keyword));
  const onCards = new Set(Object.values(entry.cards ?? {}).flat());
  const byName = new Map(entry.components.map((component) => [component.name, component]));
  const keywordsOf = (name: string): string[] => {
    const component = byName.get(name);
    return component === undefined ? [] : (listingOf(component).keywords ?? []);
  };
  return entry.components
    .filter((component) => listingOf(component).parent === undefined && !onCards.has(component.name))
    .map((component) => {
      const listing = listingOf(component);
      const summary = summaryOf(component.signature?.doc);
      const preview = entry.previews?.[component.name];
      const category = categoryOr(listing.category);
      const parts = entry.components.filter((part) => listingOf(part).parent === component.name).map((part) => part.name);
      const also = entry.cards?.[component.name] ?? [];
      const keywords = [...new Set([...(listing.keywords ?? []), ...also.flatMap(keywordsOf), ...packKeywords])];
      return {
        name: component.name,
        ...(summary === undefined ? {} : { summary }),
        ...(preview === undefined ? {} : { preview: under(preview) }),
        ...(category === undefined ? {} : { category }),
        ...(parts.length === 0 ? {} : { parts }),
        ...(also.length === 0 ? {} : { also }),
        ...(keywords.length === 0 ? {} : { keywords }),
      };
    });
}

/** `entry`'s function names and their summaries, as `packs.json` lists them; nothing when it exports none. */
function functionsListed(entry: Entry): Pick<ListedPack, "functions" | "functionSummaries"> {
  const functions = entry.functions ?? [];
  if (functions.length === 0) return {};
  return {
    functions: functions.map(({ name }) => name),
    functionSummaries: functions.map(({ name, signature }) => {
      const summary = summaryOf(signature.doc ?? undefined);
      return summary === undefined ? { name } : { name, summary };
    }),
  };
}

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
      componentSummaries: componentSummaries(newest),
      ...functionsListed(newest),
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
