// The gate on `main` (docs/pack-index.md, decision 11): a pack without a picture of itself isn't eligible for the
// index, so the build fails while `packs.json` lists one.

import type { PacksList } from "./lists.ts";

/**
 * The packs `list` gives with no picture, built-ins left out (theirs come from the index's own folders).
 *
 * @example
 * picturelessPacks({ format: 1, generated: "…", packs: [{ name: "@kit/dial", components: [], componentSummaries: [], versions: ["1.0.0"] }] });
 * // ["@kit/dial"]
 */
export function picturelessPacks(list: PacksList): string[] {
  return list.packs.filter((pack) => pack.builtIn !== true && pack.preview === undefined).map(({ name }) => name);
}
