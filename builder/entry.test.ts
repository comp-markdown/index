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
  const served = badge("1.0.0", { files, manifest: { compmd: { document: "./index.comp.md", previews } } }).files;
  const text: Record<string, string> = {};
  const binary: Record<string, Uint8Array> = {};
  for (const [path, content] of Object.entries(served)) {
    if (typeof content === "string") text[path] = content;
    else binary[path] = content;
  }
  return { text, binary, packs: {} };
}

const VERSION = { version: "1.0.0", tarball: "" };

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

  it("gives the pack's category when it is a label, any label, and none otherwise", () => {
    const withCategory = (category: unknown) => {
      const files = checked(undefined);
      files.text["package.json"] = JSON.stringify({ name: "@kit/badge", version: "1.0.0", compmd: { document: "./index.comp.md", category } });
      return makeEntry("@kit/badge", VERSION, files, NOW).entry.category;
    };
    assert.equal(withCategory("maps"), "maps");
    assert.equal(withCategory("sheet-music"), "sheet-music");
    assert.equal(withCategory("Maps & places"), undefined);
    assert.equal(withCategory(3), undefined);
  });
});
