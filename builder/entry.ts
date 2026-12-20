// An entry: what the index says of one version of one pack (the registry companion, section 6.4; docs/pack-index.md,
// decision 9), made from its checked files. Its document is processed as a processor validates it, which runs no
// component (decision 5).

import { componentsOf, process, type FunctionDefinition, type FunctionHeader, type ListedComponent, type PackRelease, type ParseRoot, type Request, type Signature } from "@compmd/processor";
import { fileSources, type ExpandedNode } from "@compmd/render";
import type { CheckedFiles } from "./checked-files.ts";
import type { PublishedVersion } from "./npm-versions.ts";
import { pictureProblem } from "./picture.ts";
import { sharedCards } from "./shared-cards.ts";

/** A component an entry describes. */
export interface EntryComponent {
  name: string;
  kind: "compmd" | "code" | "host";
  language?: string;
  /** As the parse tree writes it, with its `parent`, `category` and `keywords` when it gives them (spec §7.3). */
  signature?: Signature;
}

/** A function an entry describes (spec §7.9): one its document defines and exports, its header as the parse tree writes it. */
export interface EntryFunction {
  name: string;
  signature: FunctionHeader;
}

/** An entry, as `packs/<scope>/<name>/<version>.json` holds it. */
export interface Entry {
  format: 1;
  name: string;
  version: string;
  /** For a built-in (CMD-506's entries), which has none of the registry's keys. */
  builtIn?: true;
  integrity?: string;
  published?: string;
  unpackedSize?: number;
  description?: string;
  license?: string;
  repository?: string;
  homepage?: string;
  keywords?: string[];
  category?: string;
  languages?: string[];
  /** The spec version it is written for, `MAJOR.MINOR`: `1.0` when it names none. A built-in has none. */
  spec?: string;
  peerDependencies?: Record<string, string>;
  components: EntryComponent[];
  fonts?: string[];
  /** In its document's order; absent when it exports none. */
  functions?: EntryFunction[];
  readme?: string;
  demo?: { path: string; files: string[] };
  preview?: string;
  /** A picture of each component, by its name: a path in the pack, served as `preview` is. */
  previews?: Record<string, string>;
  /** Each shared card, by its component's name: the components on it, in order. */
  cards?: Record<string, string[]>;
  withdrawn?: { reason: string; at: string };
}

/** An entry, the files it names, by their paths in the pack, and what was left out of it, for the report. */
export interface Made {
  entry: Entry;
  files: Record<string, string | Uint8Array>;
  notes: string[];
  /** The demo's F diagnostics, processed with the pack: what a listing's check refuses (decision 10). */
  demoFailures: string[];
}

interface Manifest {
  name?: unknown;
  version?: unknown;
  description?: unknown;
  license?: unknown;
  repository?: unknown;
  homepage?: unknown;
  keywords?: unknown;
  peerDependencies?: unknown;
  compmd?: string | CompmdObject;
}

/** The `compmd` field's object form (the registry companion, section 2). */
interface CompmdObject {
  document?: unknown;
  category?: unknown;
  languages?: unknown;
  demo?: unknown;
  preview?: unknown;
  previews?: unknown;
  cards?: unknown;
  spec?: unknown;
}

/** The `compmd` field as its object: its string form names the document alone. */
const compmdOf = (field: Manifest["compmd"]): CompmdObject | undefined => (typeof field === "string" ? { document: field } : typeof field === "object" && field !== null ? field : undefined);

/**
 * The spec version the pack is written for (the registry companion, section 2): its `compmd.spec`, or `1.0` when it
 * names none.
 *
 * @throws Error when its `compmd.spec` isn't a version `MAJOR.MINOR`, which no processor loads (spec §6.4).
 */
export function specOf(compmd: CompmdObject): string {
  if (compmd.spec === undefined) return "1.0";
  if (typeof compmd.spec === "string" && /^\d+\.\d+$/.test(compmd.spec)) return compmd.spec;
  throw new Error(`its compmd.spec, ${JSON.stringify(compmd.spec)}, isn't a spec version MAJOR.MINOR`);
}

/** A path the manifest names, as the pack's files are keyed: `./index.comp.md` is `index.comp.md`. */
const inPack = (path: string): string => path.replace(/^\.\//, "");

const stringOr = (value: unknown): string | undefined => (typeof value === "string" && value !== "" ? value : undefined);
/** `value` when it is a category (the companion, section 2): lowercase words joined by `-`, at most 32 characters. */
export const categoryOr = (value: unknown): string | undefined => (typeof value === "string" && value.length <= 32 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value) ? value : undefined);
const stringsOr = (value: unknown): string[] | undefined => (Array.isArray(value) && value.every((item) => typeof item === "string") ? value : undefined);

/** A `repository` field as a URL: `git+https://github.com/kit/charts.git` is `https://github.com/kit/charts`. */
export function repositoryUrl(repository: unknown): string | undefined {
  const url = stringOr(typeof repository === "object" && repository !== null ? (repository as { url?: unknown }).url : repository);
  if (url === undefined) return undefined;
  const github = /^github:(.+)$/.exec(url) ?? /^([\w.-]+\/[\w.-]+)$/.exec(url);
  if (github) return `https://github.com/${github[1] ?? ""}`;
  return url.replace(/^git\+/, "").replace(/^git:\/\//, "https://").replace(/\.git$/, "");
}

/** What implements a component, as an entry says it: the processor's kinds, `compmd`, `processor` or a language. */
export function componentOf({ name, kind, signature }: ListedComponent): EntryComponent {
  const described = signature === undefined ? {} : { signature };
  if (kind === "compmd") return { name, kind: "compmd", ...described };
  if (kind === "processor" || kind === "host") return { name, kind: "host", ...described };
  return { name, kind: "code", language: kind, ...described };
}

/** A list of names an export gives, or every one (`*`). */
type ExportedNames = string[] | "*";

const namesOr = (value: unknown): ExportedNames => (value === "*" ? "*" : (stringsOr(value) ?? []));

/** What the document's frontmatter exports: its component names, its fonts and its function names, each a list or `*`. */
function exportsOf(parse: ParseRoot): { names: ExportedNames; fonts: string[]; functions: ExportedNames } {
  const frontmatter = parse.children.find((node) => node.type === "yaml" || node.type === "toml") as
    | { parsed?: { md?: { export?: { names?: unknown; fonts?: unknown; functions?: unknown } } } }
    | undefined;
  const exported = frontmatter?.parsed?.md?.export;
  return { names: namesOr(exported?.names), fonts: stringsOr(exported?.fonts) ?? [], functions: namesOr(exported?.functions) };
}

/** The function fences in `nodes`, at any depth, in document order. */
function functionDefinitionsIn(nodes: readonly unknown[]): FunctionDefinition[] {
  return nodes.flatMap((node) => {
    const { type, children } = node as { type?: string; children?: unknown[] };
    return type === "functionDefinition" ? [node as FunctionDefinition] : functionDefinitionsIn(children ?? []);
  });
}

/**
 * The functions `parse` defines that `exported` names, or every one (`*`), in its order: a document's own alone, as it
 * never re-exports an imported function (spec §6.2).
 */
function exportedFunctions(parse: ParseRoot, exported: ExportedNames): EntryFunction[] {
  const defined = functionDefinitionsIn(parse.children);
  return defined
    .filter(({ name }, index) => (exported === "*" || exported.includes(name)) && defined.findIndex((other) => other.name === name) === index)
    .map(({ name, signature }) => ({ name, signature }));
}

/** The F diagnostics of `processed`, each as a line. */
const failures = (diagnostics: { code: string; message: string; file?: string; range: { start: { line: number } } }[]): string[] =>
  diagnostics.filter(({ code }) => code.startsWith("F")).map(({ code, message, file, range }) => `${code} ${file ?? ""}:${String(range.start.line)} ${message}`);

/** The text of each `compmd` example in `nodes` (spec §7.8), at any depth: a document of its own, with its own reads. */
function examplesIn(nodes: readonly unknown[]): string[] {
  return nodes.flatMap((node) => {
    const { type, lang, value, children } = node as { type?: string; lang?: string; value?: unknown; children?: unknown[] };
    const own = type === "code" && lang === "compmd" && typeof value === "string" ? [value] : [];
    return [...own, ...examplesIn(children ?? [])];
  });
}

/**
 * The document's own files its uses' file params name, each as a path from the pack's root: those the host reads when
 * it renders (a code component's drawing), which processing doesn't load. A pack's own file comes with the pack.
 */
function fileParamPaths(expanded: readonly ExpandedNode[], documentPath: string): string[] {
  return fileSources(expanded)
    .filter(({ destination, pack }) => destination === "file" && !pack)
    .map(({ url }) => decodeURIComponent(new URL(url, `file:///${documentPath}`).pathname.slice(1)));
}

/**
 * The files of the pack the document `request` names reads besides itself: the documents it imports, its data, the
 * files its file params name, and those its examples read, each example read as a document in its place. Only files
 * in the pack: its text files, `request.files`, and `binary`, its others (a PDF a file param names).
 */
export function demoReads(request: Request, binary: readonly string[] = []): string[] {
  const inPackFiles = new Set([...Object.keys(request.files ?? {}), ...binary]);
  const readsOf = (text: string): string[] => {
    const document = { ...request, files: { ...request.files, [request.path]: text } };
    const documents = componentsOf(document).groups.flatMap(({ file }) => (file !== undefined ? [file] : []));
    const processed = process(document);
    const data = processed.cacheKeys.map(({ key }) => key);
    const files = fileParamPaths(processed.expanded.children as ExpandedNode[], request.path);
    const nested = examplesIn(processed.parse.children).flatMap(readsOf);
    return [...documents, ...data, ...files, ...nested];
  };
  return [...new Set(readsOf(request.files?.[request.path] ?? ""))].filter((path) => path !== request.path && inPackFiles.has(path));
}

/**
 * The entry of `published`, a version of `name`, from its checked files.
 *
 * @throws Error when it can't have one: its `package.json` names another pack or version, has no `compmd` field or a
 *   `compmd.spec` that isn't a version, its document is missing or has an F diagnostic.
 */
export function makeEntry(name: string, published: PublishedVersion, checked: CheckedFiles, now: string): Made {
  const { text, binary, packs } = checked;
  const manifest = JSON.parse(text["package.json"] ?? "{}") as Manifest;
  if (manifest.name !== name || manifest.version !== published.version) throw new Error(`its package.json is ${String(manifest.name)} ${String(manifest.version)}`);
  const compmd = compmdOf(manifest.compmd);
  if (compmd === undefined) throw new Error("its package.json has no compmd field");
  const spec = specOf(compmd);
  const document = stringOr(compmd.document) === undefined ? undefined : inPack(compmd.document as string);
  if (document === undefined || text[document] === undefined) throw new Error(`its document, ${String(compmd.document)}, isn't in the pack`);

  const request: Request = { path: document, files: text, packs: packs as Record<string, PackRelease[]>, now, mode: "strict" };
  const processed = process(request);
  const failed = failures(processed.diagnostics);
  if (failed.length > 0) throw new Error(`its document doesn't process: ${failed.join("; ")}`);
  const exported = exportsOf(processed.parse);
  // What it exports may be its own definitions or what it imports from its files (a built module with a signature
  // fence), never the processor's.
  const named = componentsOf(request).groups.flatMap((group) => (group.provided ? [] : group.components));
  const exportedOnes = named.filter((component, index) => (exported.names === "*" || exported.names.includes(component.name)) && named.findIndex(({ name }) => name === component.name) === index);
  const components = exportedOnes.map(componentOf);
  const functions = exportedFunctions(processed.parse, exported.functions);

  const notes: string[] = [];
  const files: Record<string, string | Uint8Array> = {};
  let demo: Entry["demo"];
  let demoFailures: string[] = [];
  const demoPath = stringOr(compmd.demo) === undefined ? undefined : inPack(compmd.demo as string);
  if (demoPath !== undefined && text[demoPath] === undefined) notes.push(`its demo, ${demoPath}, isn't a text file of the pack: left out`);
  else if (demoPath !== undefined) {
    const demoRequest: Request = { path: demoPath, files: text, packs: packs as Record<string, PackRelease[]>, now };
    demo = { path: demoPath, files: [demoPath, ...demoReads(demoRequest, Object.keys(binary))] };
    for (const path of demo.files) files[path] = text[path] ?? binary[path] ?? "";
    demoFailures = failures(process({ ...demoRequest, mode: "strict" }).diagnostics);
  }
  /** `path` as a picture the entry keeps, its file added to `files`; or `undefined`, with a note, when it breaks the rules. */
  const keptPicture = (path: string, what: string): string | undefined => {
    // A file that reads as text is among the text files, and is no picture either.
    const asText = text[path];
    const bytes = binary[path] ?? (asText === undefined ? undefined : new TextEncoder().encode(asText));
    const problem = pictureProblem(bytes);
    if (problem !== undefined || bytes === undefined) {
      notes.push(`${what}, ${path}, is left out: ${problem ?? ""}`);
      return undefined;
    }
    files[path] = bytes;
    return path;
  };
  // A pack without a picture of itself isn't listed (docs/pack-index.md, decision 11): the version gets no entry.
  const previewPath = stringOr(compmd.preview) === undefined ? undefined : inPack(compmd.preview as string);
  if (previewPath === undefined) throw new Error("it names no picture, `compmd.preview`: the index lists no pack without one");
  const preview = keptPicture(previewPath, "its picture");
  if (preview === undefined) throw new Error(`${notes.pop() ?? "its picture is left out"}, and the index lists no pack without one`);
  const previews: Record<string, string> = {};
  const componentPictures = typeof compmd.previews === "object" && compmd.previews !== null ? Object.entries(compmd.previews) : [];
  for (const [component, path] of componentPictures) {
    if (!components.some(({ name: listed }) => listed === component)) notes.push(`the picture of ${component} is left out: the entry lists no such component`);
    else if (stringOr(path) === undefined) notes.push(`the picture of ${component} is left out: it names no path`);
    else {
      const kept = keptPicture(inPack(path as string), `the picture of ${component}`);
      if (kept !== undefined) previews[component] = kept;
    }
  }

  const entry: Entry = {
    format: 1,
    name,
    version: published.version,
    ...optional("integrity", published.integrity),
    ...optional("published", published.published),
    ...optional("unpackedSize", published.unpackedSize),
    ...optional("description", stringOr(manifest.description)),
    ...optional("license", stringOr(manifest.license)),
    ...optional("repository", repositoryUrl(manifest.repository)),
    ...optional("homepage", stringOr(manifest.homepage)),
    ...optional("keywords", stringsOr(manifest.keywords)),
    ...optional("category", categoryOr(compmd.category)),
    ...optional("languages", stringsOr(compmd.languages)),
    spec,
    ...optional("peerDependencies", typeof manifest.peerDependencies === "object" && manifest.peerDependencies !== null ? (manifest.peerDependencies as Record<string, string>) : undefined),
    components,
    ...optional("fonts", exported.fonts.length > 0 ? exported.fonts : undefined),
    ...optional("functions", functions.length > 0 ? functions : undefined),
    ...optional("readme", text["README.md"]),
    ...optional("demo", demo),
    ...optional("preview", preview),
    ...optional("previews", Object.keys(previews).length > 0 ? previews : undefined),
    ...optional("cards", sharedCards(compmd.cards, components, notes)),
  };
  return { entry, files, notes, demoFailures };
}

/** `{[key]: value}`, or nothing when `value` is `undefined`: an entry has no key with nothing to say. */
function optional<K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } {
  return (value === undefined ? {} : { [key]: value }) as { [P in K]?: V };
}
