// A listing pull request's checks (docs/pack-index.md, decision 10): the change itself, then each pack it adds: on npm,
// not listed already, a pack (the `compmd` field, the `compmd-pack` keyword), its newest version's entry built by the
// builder, an SPDX licence, its picture and its demo; names close to a listed one flagged for the maintainer. What it
// finds is one Markdown comment.

import parseSpdx from "spdx-expression-parse";
import { checkedFiles, type Source } from "./checked-files.ts";
import { closeNames } from "./close-names.ts";
import { makeEntry, type Entry } from "./entry.ts";
import { listingChange } from "./listing-change.ts";
import { publishedVersions } from "./npm-versions.ts";
import { newestFirst } from "./semver.ts";

/** What the checks found: errors fail the check; flags are for the maintainer. */
export interface Findings {
  errors: string[];
  flags: string[];
  /** Each added pack's entry, as the builder would write it. */
  entries: Entry[];
}

/** Whether `license` is an SPDX expression. */
function isSpdx(license: string | undefined): boolean {
  if (license === undefined) return false;
  try {
    parseSpdx(license);
    return true;
  } catch {
    return false;
  }
}

/** The checks of one added pack, its newest version's. */
async function checkPack(name: string, listed: readonly string[], source: Source, findings: Findings): Promise<void> {
  findings.flags.push(...closeNames(name, listed).map((flag) => `${name}: ${flag}`));
  const versions = await publishedVersions(source.registry, name, source.fetch);
  const newest = newestFirst(versions.filter(({ deprecated }) => deprecated === undefined).map(({ version }) => version))[0];
  const published = versions.find(({ version }) => version === newest);
  if (!published) {
    findings.errors.push(`${name}: npm has no version of it that isn't deprecated`);
    return;
  }
  const id = `${name}@${published.version}`;
  let made;
  try {
    const checked = await checkedFiles(name, published.version, source);
    const keywords = (JSON.parse(checked.text["package.json"] ?? "{}") as { keywords?: unknown }).keywords;
    if (!Array.isArray(keywords) || !keywords.includes("compmd-pack")) findings.errors.push(`${id}: its package.json's keywords don't have \`compmd-pack\``);
    made = makeEntry(name, published, checked, source.now);
  } catch (error) {
    findings.errors.push(`${id}: no entry can be built: ${(error as Error).message}`);
    return;
  }
  findings.entries.push(made.entry);
  if (!isSpdx(made.entry.license)) findings.errors.push(`${id}: its licence, ${made.entry.license ?? "none"}, isn't an SPDX licence`);
  for (const note of made.notes) findings.errors.push(`${id}: ${note}`);
  for (const failure of made.demoFailures) findings.errors.push(`${id}: its demo doesn't process with the pack: ${failure}`);
}

/** The checks of `head`, a pull request's `listing.json`, against `base`, `main`'s. */
export async function checkListing(base: string, head: string, source: Source): Promise<Findings> {
  const change = listingChange(base, head);
  const findings: Findings = { errors: [...change.errors], flags: [], entries: [] };
  const listed = (JSON.parse(base) as { packs?: { name?: string }[] }).packs?.flatMap(({ name }) => (name === undefined ? [] : [name])) ?? [];
  for (const name of change.added) {
    if (listed.includes(name)) findings.errors.push(`${name} is listed already`);
    else await checkPack(name, listed, source, findings);
  }
  return findings;
}

/** The marker that finds the checks' comment again, to update it at each push. */
export const MARKER = "<!-- compmd-index-checks -->";

/** The findings as the pull request's comment. */
export function commentOf(findings: Findings): string {
  const list = (lines: string[]) => lines.map((line) => `- ${line}`);
  const entry = ({ name, version, category, license, components }: Entry) => [
    `### ${name} ${version}`,
    "",
    `${category ?? "no category"} · ${license ?? "no licence"}`,
    "",
    ...components.map(({ name: component, signature }) => `- \`${component}\`${signature?.params.length ? `: ${signature.params.map(({ name: param }) => `\`${param}\``).join(", ")}` : ""}`),
    "",
  ];
  return [
    MARKER,
    findings.errors.length === 0 ? "**The listing's checks pass.** A maintainer reviews it next." : `**The listing's checks found ${String(findings.errors.length)} ${findings.errors.length === 1 ? "error" : "errors"}.**`,
    "",
    ...(findings.errors.length === 0 ? [] : ["## Errors", "", ...list(findings.errors), ""]),
    ...(findings.flags.length === 0 ? [] : ["## For the maintainer", "", ...list(findings.flags), ""]),
    ...(findings.entries.length === 0 ? [] : ["## What the entry says", "", ...findings.entries.flatMap(entry)]),
  ].join("\n");
}
