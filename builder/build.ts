// One run of the builder (docs/pack-index.md, decision 16): the listing and npm in, the index's files out. An entry is
// written once, for a version that has none, and after only to add `withdrawn`; the lists are written every run.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { checkedFiles, type Source } from "./checked-files.ts";
import { builtInEntries, processorVersion } from "./built-ins.ts";
import { makeEntry, type Entry } from "./entry.ts";
import type { Listing } from "./listing.ts";
import { countDownloads } from "./downloads.ts";
import { lastDownloads, namesList, packsList, type DownloadCounts } from "./lists.ts";
import { publishedVersions } from "./npm-versions.ts";

/** What a run did, for the workflow's summary. */
export interface Report {
  /** The versions it wrote an entry for, `@kit/charts@1.0.0`. */
  built: string[];
  /** The versions it couldn't, and why: tried again next run. */
  failed: { version: string; reason: string }[];
  /** What an entry it wrote left out (a picture, a demo), and why. */
  notes: { version: string; note: string }[];
  /** The versions it marked withdrawn, and why. */
  withdrawn: { version: string; reason: string }[];
  /** The packs whose downloads it couldn't count, and why: their last count is kept. */
  uncounted: { pack: string; reason: string }[];
}

/** Every entry under `root`, by `name@version`. */
function readEntries(root: string): Map<string, Entry> {
  const entries = new Map<string, Entry>();
  const walk = (folder: string) => {
    for (const found of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, found.name);
      if (found.isDirectory()) walk(path);
      else if (found.name.endsWith(".json")) {
        const entry = JSON.parse(readFileSync(path, "utf8")) as Entry;
        entries.set(`${entry.name}@${entry.version}`, entry);
      }
    }
  };
  try {
    walk(join(root, "packs"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  return entries;
}

/** Writes `text` or `bytes` at `path` under `root`, making its folders. */
function write(root: string, path: string, content: string | Uint8Array): void {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

const entryPath = (entry: Entry): string => `packs/${entry.name}/${entry.version}.json`;
const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

/**
 * Builds the index under `root` (`site/v1`) from `listing` and the registry `source` names: writes an entry for each
 * listed pack's version that has none, and again for each of `rebuild` (`name@version`) not deprecated, an entry an
 * older builder got wrong; marks withdrawn what left the listing or the registry, and writes `packs.json` and
 * `names.json` again. Runs no pack code. A version it can't build again keeps its entry.
 */
export async function buildIndex(root: string, listing: Listing, source: Source, rebuild: ReadonlySet<string> = new Set()): Promise<Report> {
  const report: Report = { built: [], failed: [], notes: [], withdrawn: [], uncounted: [] };
  const entries = readEntries(root);
  const withdraw = (entry: Entry, reason: string) => {
    if (entry.withdrawn || entry.builtIn) return;
    entry.withdrawn = { reason, at: source.now };
    write(root, entryPath(entry), json(entry));
    report.withdrawn.push({ version: `${entry.name}@${entry.version}`, reason });
  };

  const withdrawnPacks = new Map(listing.withdrawn.map(({ name, reason }) => [name, reason]));
  const listed = new Set(listing.packs.map(({ name }) => name));
  for (const entry of entries.values()) {
    const reason = withdrawnPacks.get(entry.name) ?? (listed.has(entry.name) ? undefined : "it is no longer listed");
    if (reason !== undefined) withdraw(entry, reason);
  }

  for (const name of [...listed].filter((pack) => !withdrawnPacks.has(pack))) {
    let versions;
    try {
      versions = await publishedVersions(source.registry, name, source.fetch);
    } catch (error) {
      report.failed.push({ version: name, reason: (error as Error).message });
      continue;
    }
    const onRegistry = new Set(versions.map(({ version }) => version));
    for (const entry of entries.values()) if (entry.name === name && !onRegistry.has(entry.version)) withdraw(entry, "the registry no longer has it");
    for (const published of versions) {
      const id = `${name}@${published.version}`;
      const existing = entries.get(id);
      if (existing) {
        if (published.deprecated !== undefined) withdraw(existing, `deprecated: ${published.deprecated}`);
        if (!rebuild.has(id) || published.deprecated !== undefined) continue;
      }
      if (published.deprecated !== undefined) continue;
      try {
        const made = makeEntry(name, published, await checkedFiles(name, published.version, source), source.now);
        for (const [path, content] of Object.entries(made.files)) write(root, `packs/${name}/${published.version}/${path}`, content);
        write(root, entryPath(made.entry), json(made.entry));
        entries.set(id, made.entry);
        report.built.push(id);
        for (const note of made.notes) report.notes.push({ version: id, note });
      } catch (error) {
        report.failed.push({ version: id, reason: (error as Error).message });
      }
    }
  }

  // The built-ins, once for each processor version (decision 6).
  const builtIns = source.builtIns === false ? [] : builtInEntries(source.processorVersion ?? processorVersion(), source.now);
  // A built-in's entry is ours, made from the processor and `builtins/`: written again when what it says changed (a
  // new demo or picture), where a registry version's is written once.
  for (const { entry: builtIn, files, notes } of builtIns) {
    const id = `${builtIn.name}@${builtIn.version}`;
    const existing = entries.get(id);
    if (existing && json(existing) === json(builtIn)) continue;
    for (const [path, content] of Object.entries(files)) write(root, `packs/${builtIn.name}/${builtIn.version}/${path}`, content);
    write(root, entryPath(builtIn), json(builtIn));
    entries.set(id, builtIn);
    report.built.push(id);
    for (const note of notes) report.notes.push({ version: id, note });
  }

  const all = [...entries.values()];
  const last = lastDownloads(readText(root, "packs.json"));
  let downloads: DownloadCounts = last;
  if (source.downloadsApi !== undefined) {
    const counted = await countDownloads(packsList(all, source.now).packs.filter((pack) => pack.builtIn !== true).map((pack) => pack.name), last, source.downloadsApi, source.fetch, source.now);
    report.uncounted.push(...counted.kept);
    downloads = counted;
  }
  write(root, "packs.json", json(packsList(all, source.now, downloads)));
  write(root, "names.json", json(namesList(all)));
  return report;
}

/** The text at `path` under `root`, or none. */
function readText(root: string, path: string): string | undefined {
  try {
    return readFileSync(join(root, path), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

/** The report as Markdown, for the workflow's summary. */
export function reportText(report: Report): string {
  const section = (title: string, lines: string[]) => (lines.length === 0 ? [] : [`## ${title}`, "", ...lines.map((line) => `- ${line}`), ""]);
  return [
    `# The pack index: ${String(report.built.length)} built, ${String(report.failed.length)} failed, ${String(report.withdrawn.length)} withdrawn`,
    "",
    ...section("Built", report.built),
    ...section("Couldn't build (tried again next run)", report.failed.map(({ version, reason }) => `${version}: ${reason}`)),
    ...section("Left out of an entry", report.notes.map(({ version, note }) => `${version}: ${note}`)),
    ...section("Withdrawn", report.withdrawn.map(({ version, reason }) => `${version}: ${reason}`)),
    ...section("Downloads not counted (the last count kept)", report.uncounted.map(({ pack, reason }) => `${pack}: ${reason}`)),
  ].join("\n");
}
