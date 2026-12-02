// What a pull request changes in `listing.json` (docs/pack-index.md, decision 10): only names added or removed, in its
// format, kept in name order.

/** The packs a change adds and removes, and what is wrong with it. */
export interface ListingChange {
  added: string[];
  removed: string[];
  errors: string[];
}

interface Raw {
  format?: unknown;
  packs?: unknown;
  withdrawn?: unknown;
  [key: string]: unknown;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** What is wrong with the listed pack `pack`, at `index`: it names a pack, the day it was listed and by whom, nothing else. */
function packErrors(pack: unknown, index: number): string[] {
  const { name, listed, by, ...rest } = (pack ?? {}) as Record<string, unknown>;
  const where = typeof name === "string" ? name : `the pack at ${String(index + 1)}`;
  return [
    ...(typeof name === "string" && /^@[a-z0-9][a-z0-9._~-]*\/[a-z0-9][a-z0-9._~-]*$/.test(name) ? [] : [`${where}: its name isn't a scoped npm name`]),
    ...(typeof listed === "string" && DAY.test(listed) ? [] : [`${where}: \`listed\` isn't a day, as 2026-12-01`]),
    ...(typeof by === "string" && by.trim() !== "" ? [] : [`${where}: \`by\` says nothing of who listed it`]),
    ...Object.keys(rest).map((key) => `${where}: \`${key}\` isn't a key of a listed pack`),
  ];
}

/** The names of `raw`'s packs, for a list that is one. */
const namesOf = (packs: unknown): string[] => (Array.isArray(packs) ? packs.map((pack) => String((pack as { name?: unknown } | null)?.name)) : []);

/**
 * What `head`, a pull request's `listing.json`, changes from `base`, `main`'s: the names it adds and removes, and
 * anything else it changes or gets wrong, as errors.
 */
export function listingChange(base: string, head: string): ListingChange {
  let before: Raw;
  let after: Raw;
  try {
    before = JSON.parse(base) as Raw;
    after = JSON.parse(head) as Raw;
  } catch (error) {
    return { added: [], removed: [], errors: [`listing.json isn't JSON: ${(error as Error).message}`] };
  }
  const errors: string[] = [];
  if (after.format !== 1) errors.push(`listing.json is format ${String(after.format)}, not 1`);
  if (!Array.isArray(after.packs)) return { added: [], removed: [], errors: [...errors, "listing.json's `packs` isn't a list"] };
  for (const key of Object.keys(after)) if (!["format", "packs", "withdrawn"].includes(key)) errors.push(`\`${key}\` isn't a key of listing.json`);
  after.packs.forEach((pack, index) => errors.push(...packErrors(pack, index)));

  const names = namesOf(after.packs);
  const sorted = [...names].sort();
  if (names.some((name, index) => name !== sorted[index])) errors.push("the packs aren't in name order");
  const twice = names.filter((name, index) => names.indexOf(name) !== index);
  for (const name of new Set(twice)) errors.push(`${name} is listed twice`);

  const beforeNames = new Set(namesOf(before.packs));
  const afterNames = new Set(names);
  const added = names.filter((name) => !beforeNames.has(name));
  const removed = [...beforeNames].filter((name) => !afterNames.has(name));
  const beforeByName = new Map((Array.isArray(before.packs) ? before.packs : []).map((pack) => [String((pack as { name?: unknown }).name), JSON.stringify(pack)]));
  for (const pack of after.packs) {
    const name = String((pack as { name?: unknown } | null)?.name);
    const was = beforeByName.get(name);
    if (was !== undefined && was !== JSON.stringify(pack)) errors.push(`${name}: a listed pack is changed; a pull request only adds or removes names`);
  }
  return { added, removed, errors };
}
