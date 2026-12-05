// A version's files, fetched and checked as a host checks a pack (the registry companion, section 3): its tarball
// against its integrity and the size cap, then unpacked, by `@compmd/registry` and its registry rules. With them, the
// packs its document imports, which processing it needs.

import type { PackRelease, Request } from "@compmd/processor";
import { memoryCache, NpmRegistry, resolvePacks } from "@compmd/registry";

/** A version's checked files, and the packs its document needs. */
export interface CheckedFiles {
  /** Its text files, by their paths in the pack. */
  text: Record<string, string>;
  /** Its other files (its images), by their paths in the pack. */
  binary: Record<string, Uint8Array>;
  /** Every pack fetched with it, itself included, for processing its documents. */
  packs: Record<string, PackRelease[]>;
}

/** Where the builder reads packs from, and its limits. */
export interface Source {
  /** The registry's URL, ending in `/`. */
  registry: string;
  fetch: typeof fetch;
  /** The largest unpacked size of a pack, in bytes. */
  maxPackSize: number;
  /** When the build runs, RFC 3339. */
  now: string;
  /** The built-ins' version; the `@compmd/processor` the builder runs when not given (a test's). */
  processorVersion?: string;
  /** `false` to leave the built-ins out, for a test of listed packs alone. */
  builtIns?: false;
  /** npm's downloads API (ending in `/`), whose counts `packs.json` gives; none counted without it. */
  downloadsApi?: string;
}

/** The document that imports everything `name` exports at exactly `version`, so the resolver fetches that version. */
const probeOf = (name: string, version: string, now: string): Request => ({
  path: "probe.comp.md",
  files: { "probe.comp.md": `---\nmd:\n  import:\n    - from: "${name}@${version}"\n      names: "*"\n---\n` },
  now,
});

/**
 * `name`'s `version`, fetched and checked, with the packs it imports.
 *
 * @throws Error saying why it can't be had: its tarball doesn't match its integrity, it is over the cap, the registry
 *   failed.
 */
export async function checkedFiles(name: string, version: string, source: Source): Promise<CheckedFiles> {
  const cache = memoryCache();
  const registry = new NpmRegistry({ url: source.registry, fetch: source.fetch });
  const resolved = await resolvePacks(probeOf(name, version, source.now), { registries: { "*": registry }, fetch: "direct", cache, maxPackSize: source.maxPackSize });
  const packs = resolved.request.packs ?? {};
  const release = packs[name]?.find((found) => found.version === version);
  const why = resolved.request.policy?.refused?.[name] ?? resolved.problems.find((problem) => problem.pack === name)?.message ?? release?.broken;
  if (!release || typeof why === "string") throw new Error(why ?? `${name} ${version} couldn't be fetched`);
  const binary = (await cache.binaryFiles?.({ pack: name, version, integrity: release.integrity ?? "" })) ?? {};
  return { text: release.files, binary, packs };
}
