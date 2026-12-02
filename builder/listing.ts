// The listing (docs/pack-index.md, decision 13): the packs the index describes, and those withdrawn with why.

/** A pack the listing names. */
export interface ListedPack {
  name: string;
}

/** A pack taken out of the listing, and why (decision 12). */
export interface WithdrawnPack {
  name: string;
  reason: string;
}

/** What `listing.json` says. */
export interface Listing {
  packs: ListedPack[];
  withdrawn: WithdrawnPack[];
}

/**
 * The listing in `text`, `listing.json`'s.
 *
 * @throws Error when it isn't format 1, or a pack has no name, or a withdrawn one no reason.
 */
export function readListing(text: string): Listing {
  const parsed = JSON.parse(text) as { format?: unknown; packs?: unknown; withdrawn?: unknown };
  if (parsed.format !== 1) throw new Error(`listing.json is format ${String(parsed.format)}, not 1`);
  const packs = arrayOf(parsed.packs, "packs").map((pack) => ({ name: stringOf(pack, "name", "a listed pack") }));
  const withdrawn = arrayOf(parsed.withdrawn ?? [], "withdrawn").map((pack) => ({ name: stringOf(pack, "name", "a withdrawn pack"), reason: stringOf(pack, "reason", "a withdrawn pack") }));
  return { packs, withdrawn };
}

function arrayOf(value: unknown, key: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`listing.json's ${key} isn't a list`);
  return value;
}

function stringOf(value: unknown, key: string, what: string): string {
  const field = (value as Record<string, unknown> | null)?.[key];
  if (typeof field !== "string" || field === "") throw new Error(`${what} in listing.json has no ${key}`);
  return field;
}
