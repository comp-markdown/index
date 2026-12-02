// The built-ins' entries (docs/pack-index.md, decision 6): `@compmd/core`, the processor's own components, and
// `@compmd/basics`, the components a sandbox ships, which the processor builds in. Their components come from the
// published `@compmd/processor` the builder depends on, whose version is theirs; their demos and pictures from this
// repository's `builtins/` (decided by the maintainer in CR-284), since the processor ships none.

import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { componentsOf, type ListedComponent, type Request } from "@compmd/processor";
import { componentOf, demoReads, type Entry, type Made } from "./entry.ts";
import { pictureProblem } from "./picture.ts";

export const CORE = "@compmd/core";
export const BASICS = "@compmd/basics";

/** Where the built-ins' demos and pictures are: `builtins/core`, `builtins/basics`. */
export const BUILTINS = join(import.meta.dirname, "../builtins");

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

/** Every file under `folder`, by its path in it: text, and the pictures as bytes. */
function filesIn(folder: string): { text: Record<string, string>; binary: Record<string, Uint8Array> } {
  const text: Record<string, string> = {};
  const binary: Record<string, Uint8Array> = {};
  const walk = (dir: string) => {
    for (const found of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, found.name);
      const inFolder = relative(folder, path).split("\\").join("/");
      if (found.isDirectory()) walk(path);
      else if (/\.(png|webp|jpe?g)$/.test(found.name)) binary[inFolder] = readFileSync(path);
      else text[inFolder] = readFileSync(path, "utf8");
    }
  };
  walk(folder);
  return { text, binary };
}

/**
 * A built-in's entry, with its demo and pictures from `folder` when it has one: the demo with what it reads, its
 * picture, and one per component (`previews/<component>.png`), each kept only within the picture limits.
 */
function builtInOf(name: string, description: string, components: ListedComponent[], version: string, now: string, folder: string | undefined): Made {
  const entry: Entry = {
    format: 1,
    name,
    version,
    builtIn: true,
    description,
    license: "Apache-2.0",
    repository: "https://github.com/comp-markdown/compmd",
    homepage: "https://compmd.dev/",
    components: components.map(componentOf),
  };
  const made: Made = { entry, files: {}, notes: [], demoFailures: [] };
  if (folder === undefined) return made;
  const { text, binary } = filesIn(folder);
  // Each component's category, parent and keywords (decided in CR-286), until signatures give them (CMD-533).
  const described = JSON.parse(text["components.json"] ?? "{}") as Record<string, { category?: string; parent?: string; keywords?: string[] }>;
  entry.components = entry.components.map((component) => ({ ...component, ...described[component.name] }));
  if (text["demo.comp.md"] !== undefined) {
    const request: Request = { path: "demo.comp.md", files: text, ambient: [BASICS], now };
    entry.demo = { path: "demo.comp.md", files: ["demo.comp.md", ...demoReads(request)] };
    for (const path of entry.demo.files) made.files[path] = text[path] ?? "";
  }
  const keep = (path: string): boolean => {
    const problem = pictureProblem(binary[path]);
    if (problem === undefined) made.files[path] = binary[path] as Uint8Array;
    else made.notes.push(`${path} is left out: ${problem}`);
    return problem === undefined;
  };
  if (binary["preview.png"] !== undefined && keep("preview.png")) entry.preview = "preview.png";
  const previews = Object.fromEntries(entry.components.flatMap(({ name: component }) => {
    const path = `previews/${component}.png`;
    return binary[path] !== undefined && keep(path) ? [[component, path]] : [];
  }));
  if (Object.keys(previews).length > 0) entry.previews = previews;
  return made;
}

/** The built-ins' entries at `version`, the processor's, with what `builtins` (this repository's) holds of each. */
export function builtInEntries(version: string, now: string, builtins: string | undefined = BUILTINS): Made[] {
  // The basics are what a document can name beyond the core once its host lists them as ambient.
  const named = (request: Request) => componentsOf(request).groups.flatMap((group) => group.components);
  const core = named(documentOf(now));
  const coreNames = new Set(core.map(({ name }) => name));
  const basics = named(documentOf(now, BASICS)).filter(({ name }) => !coreNames.has(name));
  const folder = (short: string) => (builtins === undefined ? undefined : join(builtins, short));
  return [
    builtInOf(CORE, "The processor's own components, which every document can name: boxes and layout, conditions and lists, values and inputs.", core, version, now, folder("core")),
    builtInOf(BASICS, "The components a sandbox ships, which the processor builds in: tabs, a section that folds, and steps.", basics, version, now, folder("basics")),
  ];
}
