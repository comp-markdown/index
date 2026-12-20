import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { initSync } from "@compmd/processor";
import { buildIndex, reportText } from "./build.ts";
import type { Source } from "./checked-files.ts";
import type { Entry } from "./entry.ts";
import type { Listing } from "./listing.ts";
import { badge, NOW, OLD_SKETCH, plain, PNG, sketch, unprocessable } from "./test-packs.ts";
import { testRegistry, type TestRegistry } from "./test-registry.ts";

initSync({ module: readFileSync(new URL(import.meta.resolve("@compmd/processor/compmd_wasm_bg.wasm"))) });

const CATALOG = {
  "@kit/badge": { "1.0.0": badge("1.0.0"), "1.1.0": badge("1.1.0", { files: { "preview.png": "not a picture" } }) },
  "@kit/broken": { "1.0.0": { ...badge("1.0.0"), corrupt: true } },
  "@kit/bad": { "1.0.0": unprocessable },
  "@kit/plain": { "1.0.0": plain },
  "@kit/old": { "1.0.0": { ...badge("1.0.0"), deprecated: "Use @kit/badge." } },
  "@kit/sketch": { "1.0.0": sketch },
};

const LISTED: Listing = { packs: ["@kit/badge", "@kit/broken", "@kit/bad", "@kit/old", "@kit/plain"].map((name) => ({ name })), withdrawn: [] };

let registry: TestRegistry;
let source: Source;
before(async () => {
  registry = await testRegistry(CATALOG);
  source = { registry: registry.url, fetch: globalThis.fetch.bind(globalThis), maxPackSize: 10_000_000, now: NOW, builtIns: false };
});
after(() => registry.close());

const freshRoot = () => mkdtempSync(join(tmpdir(), "index-"));
const readJson = <T>(root: string, path: string): T => JSON.parse(readFileSync(join(root, path), "utf8")) as T;

describe("buildIndex", () => {
  it("counts each listed pack's downloads into packs.json, and says which it couldn't", async () => {
    const root = freshRoot();
    const withDownloads: typeof globalThis.fetch = (input, init) => {
      const found = /\/downloads\/point\/(last-week|last-month)\/(.+)$/.exec(String(input));
      if (!found) return globalThis.fetch(input, init);
      return Promise.resolve(found[2] === "@kit/badge" ? Response.json({ downloads: found[1] === "last-week" ? 7 : 30 }) : new Response("", { status: 404 }));
    };
    const report = await buildIndex(root, LISTED, { ...source, fetch: withDownloads, downloadsApi: "https://downloads.test/" });
    const list = readJson<{ downloadsCounted?: string; packs: { name: string; downloads?: unknown }[] }>(root, "packs.json");
    assert.equal(list.downloadsCounted, NOW);
    assert.deepEqual(list.packs.map(({ name, downloads }) => [name, downloads]), [["@kit/badge", { week: 7, month: 30 }], ["@kit/plain", undefined]]);
    assert.deepEqual(report.uncounted, [{ pack: "@kit/plain", reason: "npm's downloads API answered 404" }]);
    assert.match(reportText(report), /## Downloads not counted \(the last count kept\)\n\n- @kit\/plain: npm's downloads API answered 404/);
  });

  it("writes an entry for each listed version, with its demo's files and picture, and the lists", async () => {
    const root = freshRoot();
    const report = await buildIndex(root, LISTED, source);
    assert.deepEqual(report.built, ["@kit/badge@1.0.0", "@kit/plain@1.0.0"]);
    assert.deepEqual(
      readJson<Entry>(root, "packs/@kit/plain/1.0.0.json").components.map(({ name, kind, language, signature }) => [name, kind, language, signature?.doc]),
      [
        ["plain", "compmd", undefined, undefined],
        ["dial", "code", "js", "A dial."],
      ],
    );

    const entry = readJson<Entry>(root, "packs/@kit/badge/1.0.0.json");
    assert.equal(entry.format, 1);
    assert.equal(entry.published, "2026-12-01T00:00:00.000Z");
    assert.match(entry.integrity ?? "", /^sha512-/);
    assert.equal(entry.repository, "https://github.com/kit/badge");
    assert.equal(entry.category, "text");
    assert.equal(entry.readme, "# Badge\n");
    assert.deepEqual(
      entry.components.map(({ name, kind, signature }) => [name, kind, signature?.doc, signature?.params.map(({ name: param }) => param)]),
      [["badge", "compmd", "A small label.", ["tone"]]],
    );
    assert.deepEqual(entry.demo, { path: "demo.comp.md", files: ["demo.comp.md", "data/stops.csv"] });
    assert.equal(entry.preview, "preview.png");
    assert.equal(readFileSync(join(root, "packs/@kit/badge/1.0.0/data/stops.csv"), "utf8"), "name\nQuay\n");
    assert.deepEqual([...readFileSync(join(root, "packs/@kit/badge/1.0.0/preview.png"))], [...PNG]);

    // 1.1.0's picture isn't one: the index lists no pack without one, so that version has no entry.
    assert.equal(existsSync(join(root, "packs/@kit/badge/1.1.0.json")), false);
    assert.deepEqual(report.notes, []);

    assert.deepEqual(readJson(root, "packs.json"), {
      format: 1,
      generated: NOW,
      packs: [
        { name: "@kit/badge", category: "text", summary: "A small label.", components: ["badge"], componentSummaries: [{ name: "badge", summary: "A small label." }], preview: "packs/@kit/badge/1.0.0/preview.png", versions: ["1.0.0"] },
        { name: "@kit/plain", components: ["plain", "dial"], componentSummaries: [{ name: "plain" }, { name: "dial", summary: "A dial." }], preview: "packs/@kit/plain/1.0.0/preview.png", versions: ["1.0.0"] },
      ],
    });
    assert.deepEqual(readJson(root, "names.json"), { format: 1, names: { badge: ["@kit/badge"], dial: ["@kit/plain"], plain: ["@kit/plain"] } });
  });

  it("gives a demo the files its example's file params name, which the host reads and the processor doesn't, text or not", async () => {
    const root = freshRoot();
    const report = await buildIndex(root, { packs: [{ name: "@kit/sketch" }], withdrawn: [] }, source);
    assert.deepEqual(report.built, ["@kit/sketch@1.0.0"]);
    assert.deepEqual(readJson<Entry>(root, "packs/@kit/sketch/1.0.0.json").demo, { path: "demo.comp.md", files: ["demo.comp.md", "files/plan.sketch", "files/old.sketch"] });
    assert.equal(readFileSync(join(root, "packs/@kit/sketch/1.0.0/files/plan.sketch"), "utf8"), '{"lines":[]}\n');
    assert.deepEqual([...readFileSync(join(root, "packs/@kit/sketch/1.0.0/files/old.sketch"))], [...OLD_SKETCH]);
  });

  it("builds no entry for a version that fails a check or doesn't process, and says why; nor for a deprecated one", async () => {
    const root = freshRoot();
    const report = await buildIndex(root, LISTED, source);
    assert.deepEqual(
      report.failed.map(({ version }) => version),
      ["@kit/badge@1.1.0", "@kit/broken@1.0.0", "@kit/bad@1.0.0"],
    );
    assert.match(report.failed[0]?.reason ?? "", /its picture, preview.png, is left out: it isn't a PNG, WebP or JPEG file, and the index lists no pack without one/);
    assert.match(report.failed[1]?.reason ?? "", /integrity/i);
    assert.match(report.failed[2]?.reason ?? "", /F002/);
    assert.deepEqual(readdirSync(join(root, "packs/@kit")).sort(), ["badge", "plain"]);
    assert.match(reportText(report), /2 built, 3 failed, 0 withdrawn/);
  });

  it("writes an entry once: a second run builds nothing and writes the same files", async () => {
    const root = freshRoot();
    await buildIndex(root, LISTED, source);
    const first = readFileSync(join(root, "packs/@kit/badge/1.0.0.json"), "utf8");
    const again = await buildIndex(root, LISTED, source);
    assert.deepEqual(again.built, []);
    assert.equal(readFileSync(join(root, "packs/@kit/badge/1.0.0.json"), "utf8"), first);
  });

  it("writes an entry again when asked to, as an older builder's that got it wrong", async () => {
    const root = freshRoot();
    await buildIndex(root, LISTED, source);
    const path = join(root, "packs/@kit/badge/1.0.0.json");
    const right = readFileSync(path, "utf8");
    const wrong = { ...(JSON.parse(right) as Entry), demo: { path: "demo.comp.md", files: ["demo.comp.md"] } };
    writeFileSync(path, JSON.stringify(wrong));

    const again = await buildIndex(root, LISTED, source, new Set(["@kit/badge@1.0.0"]));
    assert.deepEqual(again.built, ["@kit/badge@1.0.0"]);
    assert.equal(readFileSync(path, "utf8"), right);
  });

  it("marks a withdrawn pack's entries, keeps them, and leaves it out of the lists, which stay, empty", async () => {
    const root = freshRoot();
    await buildIndex(root, LISTED, source);
    const report = await buildIndex(root, { packs: [], withdrawn: [{ name: "@kit/badge", reason: "Its author asked." }] }, { ...source, now: "2026-12-03T00:00:00.000Z" });
    assert.deepEqual(report.withdrawn.map(({ version }) => version).sort(), ["@kit/badge@1.0.0", "@kit/plain@1.0.0"]);
    assert.deepEqual(readJson<Entry>(root, "packs/@kit/badge/1.0.0.json").withdrawn, { reason: "Its author asked.", at: "2026-12-03T00:00:00.000Z" });
    assert.equal(readJson<Entry>(root, "packs/@kit/plain/1.0.0.json").withdrawn?.reason, "it is no longer listed");
    assert.deepEqual(readJson(root, "packs.json"), { format: 1, generated: "2026-12-03T00:00:00.000Z", packs: [] });
    assert.deepEqual(readJson(root, "names.json"), { format: 1, names: {} });
  });

  it("with nothing listed writes both lists, with no items", async () => {
    const root = freshRoot();
    await buildIndex(root, { packs: [], withdrawn: [] }, source);
    assert.deepEqual(readJson(root, "packs.json"), { format: 1, generated: NOW, packs: [] });
    assert.deepEqual(readJson(root, "names.json"), { format: 1, names: {} });
  });

  it("writes the built-ins' entries once for each processor version, built in, listed first", async () => {
    const root = freshRoot();
    const withBuiltIns: Source = { registry: source.registry, fetch: source.fetch, maxPackSize: source.maxPackSize, now: NOW, processorVersion: "9.9.9" };
    const report = await buildIndex(root, { packs: [{ name: "@kit/badge" }], withdrawn: [] }, withBuiltIns);
    assert.deepEqual(report.built, ["@kit/badge@1.0.0", "@compmd/core@9.9.9", "@compmd/basics@9.9.9"]);

    const core = readJson<Entry>(root, "packs/@compmd/core/9.9.9.json");
    assert.equal(core.builtIn, true);
    assert.equal(core.integrity, undefined);
    for (const name of ["box", "grid", "if", "each"]) assert.ok(core.components.some((component) => component.name === name), `core gives ${name}`);
    const basics = readJson<Entry>(root, "packs/@compmd/basics/9.9.9.json");
    assert.deepEqual(basics.components.map(({ name }) => name).sort(), ["foldable", "steps", "tab", "tabs"]);

    // Their demos and pictures, from builtins/: core's demo reads its ports, and each component has its picture.
    assert.deepEqual(core.demo, { path: "demo.comp.md", files: ["demo.comp.md", "data/ports.yaml"] });
    assert.equal(core.preview, "preview.png");
    assert.deepEqual(Object.keys(core.previews ?? {}).sort(), core.components.map(({ name }) => name).sort());
    assert.equal(core.previews?.box, "previews/box.png");
    assert.ok(readFileSync(join(root, "packs/@compmd/core/9.9.9/previews/box.png")).length > 0);
    assert.equal(readFileSync(join(root, "packs/@compmd/core/9.9.9/data/ports.yaml"), "utf8").startsWith("- name: Lisbon"), true);
    assert.deepEqual(Object.keys(basics.previews ?? {}).sort(), ["foldable", "steps", "tab", "tabs"]);

    const packs = readJson<{ packs: { name: string; builtIn?: boolean }[] }>(root, "packs.json").packs;
    assert.deepEqual(packs.map(({ name, builtIn }) => [name, builtIn]), [
      ["@compmd/basics", true],
      ["@compmd/core", true],
      ["@kit/badge", undefined],
    ]);
    assert.deepEqual(readJson<{ names: Record<string, string[]> }>(root, "names.json").names.tabs, ["@compmd/basics"]);

    const again = await buildIndex(root, { packs: [{ name: "@kit/badge" }], withdrawn: [] }, withBuiltIns);
    assert.deepEqual(again.built, []);
  });
});
