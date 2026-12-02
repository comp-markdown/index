// The built-ins' entries (docs/pack-index.md, decision 6): `@compmd/core`, the processor's own components, and
// `@compmd/basics`, the components a sandbox ships, which the processor builds in. Both come from the published
// `@compmd/processor` the builder depends on, whose version is theirs.

import { readFileSync } from "node:fs";
import { componentsOf, type Request } from "@compmd/processor";
import { componentOf, type Entry } from "./entry.ts";

export const CORE = "@compmd/core";
export const BASICS = "@compmd/basics";

/** The version of the `@compmd/processor` the builder runs: the built-ins'. */
export function processorVersion(): string {
  const manifest = new URL("../package.json", import.meta.resolve("@compmd/processor"));
  return (JSON.parse(readFileSync(manifest, "utf8")) as { version: string }).version;
}

/** An empty document, given the ambient packs `ambient`: a built-in pack is served only when a host lists it so. */
const documentOf = (now: string, ambient?: string): Request => ({
  path: "built-ins.comp.md",
  files: { "built-ins.comp.md": "" },
  ...(ambient === undefined ? {} : { ambient: [ambient] }),
  now,
});

/** The built-ins' entries, at `version`, the processor's. */
export function builtInEntries(version: string, now: string): Entry[] {
  // The basics are what a document can name beyond the core once its host lists them as ambient.
  const provided = (request: Request) => componentsOf(request).groups.flatMap((group) => group.components);
  const core = provided(documentOf(now));
  const coreNames = new Set(core.map(({ name }) => name));
  const basics = provided(documentOf(now, BASICS)).filter(({ name }) => !coreNames.has(name));
  const entry = (name: string, description: string, components: typeof core): Entry => ({
    format: 1,
    name,
    version,
    builtIn: true,
    description,
    license: "Apache-2.0",
    repository: "https://github.com/comp-markdown/compmd",
    homepage: "https://compmd.dev/",
    components: components.map(componentOf),
  });
  return [
    entry(CORE, "The processor's own components, which every document can name: boxes and layout, conditions and lists, values and inputs.", core),
    entry(BASICS, "The components a sandbox ships, which the processor builds in: tabs, a section that folds, and steps.", basics),
  ];
}
