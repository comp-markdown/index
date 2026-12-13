import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { initSync } from "@compmd/processor";
import type { CheckedFiles } from "./checked-files.ts";
import { makeEntry } from "./entry.ts";
import { badge, NOW, PNG } from "./test-packs.ts";

initSync({ module: readFileSync(new URL(import.meta.resolve("@compmd/processor/compmd_wasm_bg.wasm"))) });

/** `badge` 1.0.0's files as the builder has them once checked, with `previews` in its `compmd` object. */
function checked(previews: unknown, files: Record<string, string | Uint8Array> = {}): CheckedFiles {
  const served = badge("1.0.0", { files, manifest: { compmd: { document: "./index.comp.md", preview: "./preview.png", previews } } }).files;
  const text: Record<string, string> = {};
  const binary: Record<string, Uint8Array> = {};
  for (const [path, content] of Object.entries(served)) {
    if (typeof content === "string") text[path] = content;
    else binary[path] = content;
  }
  return { text, binary, packs: {} };
}

const VERSION = { version: "1.0.0", tarball: "" };

/** `badge` 1.0.0's checked files, its document `document`. */
function withDocument(document: string): CheckedFiles {
  const files = checked(undefined);
  files.text["index.comp.md"] = document;
  return files;
}

/** A function fence for `name`, which returns its `text` param as it is; with `doc` when given. */
const functionFence = (name: string, body: string, doc?: string): string[] => [
  `\`\`\`compmd function=${name}`,
  ...(doc === undefined ? [] : ["doc: |-", ...doc.split("\n").map((line) => `  ${line}`)]),
  "params:",
  "  text: string",
  "returns: string",
  "---",
  body,
  "```",
];

/** `badge`'s document with three functions, `whisper`, `shout` and `mumble`, exporting `functions`, with `more` in `md`. */
function functionsDocument(functions: string, more: string[] = []): string {
  return [
    "---",
    "md:",
    ...more,
    "  export:",
    '    pack: "@kit/badge"',
    '    version: "1.0.0"',
    "    names: [badge]",
    `    functions: ${functions}`,
    "---",
    "",
    "```compmd component=badge",
    "---",
    "**{{md.fallback}}**",
    "```",
    "",
    ...functionFence("whisper", "text", "Says it quietly.\nIn lower case."),
    "",
    ...functionFence("shout", 'text + "!"'),
    "",
    ...functionFence("mumble", "text"),
    "",
  ].join("\n");
}

describe("makeEntry", () => {
  it("keeps each component's picture, and serves it", () => {
    const made = makeEntry("@kit/badge", VERSION, checked({ badge: "./previews/badge.png" }, { "previews/badge.png": PNG }), NOW);
    assert.deepEqual(made.entry.previews, { badge: "previews/badge.png" });
    assert.deepEqual(made.files["previews/badge.png"], PNG);
    assert.deepEqual(made.notes, []);
  });

  it("leaves out a picture for a component the entry doesn't list, or one that breaks the picture rules, with a note", () => {
    const made = makeEntry("@kit/badge", VERSION, checked({ badge: "previews/badge.png", chip: "preview.png" }, { "previews/badge.png": "not a picture" }), NOW);
    assert.equal(made.entry.previews, undefined);
    assert.equal(made.files["previews/badge.png"], undefined);
    assert.deepEqual(made.notes, [
      "the picture of badge, previews/badge.png, is left out: it isn't a PNG, WebP or JPEG file",
      "the picture of chip is left out: the entry lists no such component",
    ]);
  });

  it("leaves out a picture that names no path", () => {
    assert.deepEqual(makeEntry("@kit/badge", VERSION, checked({ badge: 3 }), NOW).notes, ["the picture of badge is left out: it names no path"]);
  });

  it("makes no entry for a version that names no picture of the pack, or one that breaks the picture rules", () => {
    const files = checked(undefined);
    files.text["package.json"] = JSON.stringify({ name: "@kit/badge", version: "1.0.0", compmd: { document: "./index.comp.md" } });
    assert.throws(() => makeEntry("@kit/badge", VERSION, files, NOW), /it names no picture, `compmd.preview`: the index lists no pack without one/);
    const broken = checked(undefined, { "preview.png": "not a picture" });
    assert.throws(() => makeEntry("@kit/badge", VERSION, broken, NOW), /its picture, preview.png, is left out: it isn't a PNG, WebP or JPEG file, and the index lists no pack without one/);
  });

  it("gives the functions the document exports, in its order, each with its header", () => {
    const entry = makeEntry("@kit/badge", VERSION, withDocument(functionsDocument("[shout, whisper]")), NOW).entry;
    assert.deepEqual(entry.functions, [
      { name: "whisper", signature: { params: [{ name: "text", type: "string", optional: false, default: null, doc: null }], returns: "string", doc: "Says it quietly.\nIn lower case." } },
      { name: "shout", signature: { params: [{ name: "text", type: "string", optional: false, default: null, doc: null }], returns: "string", doc: null } },
    ]);
  });

  it("gives every function the document defines for `*`, and none it imports", () => {
    const files = withDocument(functionsDocument('"*"', ["  import:", "    - from: ./more.comp.md", "      functions: [echo]"]));
    files.text["more.comp.md"] = ["---", "md:", "  export:", "    functions: [echo]", "---", "", ...functionFence("echo", "text"), ""].join("\n");
    assert.deepEqual(
      makeEntry("@kit/badge", VERSION, files, NOW).entry.functions?.map(({ name }) => name),
      ["whisper", "shout", "mumble"],
    );
  });

  it("gives no functions when the document exports none", () => {
    assert.equal(makeEntry("@kit/badge", VERSION, checked(undefined), NOW).entry.functions, undefined);
    assert.equal(makeEntry("@kit/badge", VERSION, withDocument(functionsDocument("[]")), NOW).entry.functions, undefined);
  });

  it("gives the pack's category when it is a label, any label, and none otherwise", () => {
    const withCategory = (category: unknown) => {
      const files = checked(undefined);
      files.text["package.json"] = JSON.stringify({ name: "@kit/badge", version: "1.0.0", compmd: { document: "./index.comp.md", preview: "./preview.png", category } });
      return makeEntry("@kit/badge", VERSION, files, NOW).entry.category;
    };
    assert.equal(withCategory("maps"), "maps");
    assert.equal(withCategory("sheet-music"), "sheet-music");
    assert.equal(withCategory("Maps & places"), undefined);
    assert.equal(withCategory(3), undefined);
  });

  it("gives the spec version the pack is written for, 1.0 when it names none, and makes no entry for one that isn't a version", () => {
    const withSpec = (spec: unknown) => {
      const files = checked(undefined);
      files.text["package.json"] = JSON.stringify({ name: "@kit/badge", version: "1.0.0", compmd: { document: "./index.comp.md", preview: "./preview.png", spec } });
      return makeEntry("@kit/badge", VERSION, files, NOW).entry.spec;
    };
    assert.equal(withSpec("1.2"), "1.2");
    assert.equal(withSpec(undefined), "1.0");
    assert.equal(makeEntry("@kit/badge", VERSION, checked(undefined), NOW).entry.spec, "1.0");
    assert.throws(() => withSpec("1"), /its compmd.spec, "1", isn't a spec version MAJOR.MINOR/);
    assert.throws(() => withSpec(1.1), /its compmd.spec, 1.1, isn't a spec version MAJOR.MINOR/);
  });
});
