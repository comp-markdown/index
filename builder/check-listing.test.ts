import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, describe, it } from "node:test";
import { initSync } from "@compmd/processor";
import { checkListing, commentOf, MARKER } from "./check-listing.ts";
import type { Source } from "./checked-files.ts";
import { closeNames, editDistance } from "./close-names.ts";
import { listingChange } from "./listing-change.ts";
import { badge, NOW } from "./test-packs.ts";
import { testRegistry, type TestRegistry } from "./test-registry.ts";

initSync({ module: readFileSync(new URL(import.meta.resolve("@compmd/processor/compmd_wasm_bg.wasm"))) });

const named = (name: string, manifest: Record<string, unknown> = {}, demo?: string) => ({ "1.0.0": badge("1.0.0", { manifest: { name, ...manifest }, ...(demo === undefined ? {} : { demo }) }) });

const CATALOG = {
  "@kit/badge": named("@kit/badge"),
  "@kit/labels": named("@kit/labels"),
  "@kit/badgr": named("@kit/badgr"),
  "@kit/loose": named("@kit/loose", { keywords: ["compmd"], license: "Whatever" }),
  "@kit/stage": named("@kit/stage", {}, '---\nmd:\n  import:\n    - from: "@kit/stage@1"\n      names: [badge]\n---\n\n:: nothing-gives-this\n'),
  "@comp-markdown/shelf": named("@comp-markdown/shelf"),
};

/** A listing of `names`, each listed on 2026-12-01. */
const listing = (...names: string[]) => JSON.stringify({ format: 1, packs: names.map((name) => ({ name, listed: "2026-12-01", by: "a test" })), withdrawn: [] });
const BASE = listing("@kit/badge");

let registry: TestRegistry;
let source: Source;
before(async () => {
  registry = await testRegistry(CATALOG);
  source = { registry: registry.url, fetch: globalThis.fetch.bind(globalThis), maxPackSize: 10_000_000, now: NOW };
});
after(() => registry.close());

describe("listingChange", () => {
  it("gives the names added and removed", () => {
    assert.deepEqual(listingChange(listing("@kit/a", "@kit/b"), listing("@kit/b", "@kit/c")), { added: ["@kit/c"], removed: ["@kit/a"], errors: [] });
  });

  it("refuses packs out of order or twice, a changed pack, keys it doesn't know, and fields that aren't right", () => {
    const head = JSON.stringify({
      format: 1,
      packs: [
        { name: "@kit/b", listed: "2026-12-01", by: "a test" },
        { name: "@kit/a", listed: "2026-12-02", by: "a test" },
        { name: "@kit/b", listed: "yesterday", by: "", homepage: "x" },
      ],
      extra: true,
    });
    assert.deepEqual(listingChange(listing("@kit/a"), head).errors, [
      "`extra` isn't a key of listing.json",
      "@kit/b: `listed` isn't a day, as 2026-12-01",
      "@kit/b: `by` says nothing of who listed it",
      "@kit/b: `homepage` isn't a key of a listed pack",
      "the packs aren't in name order",
      "@kit/b is listed twice",
      "@kit/a: a listed pack is changed; a pull request only adds or removes names",
    ]);
  });

  it("refuses what isn't JSON", () => {
    assert.match(listingChange(BASE, "{").errors[0] ?? "", /isn't JSON/);
  });
});

describe("closeNames", () => {
  it("flags a name one or two edits from a listed one, and CompMD's own scopes", () => {
    assert.equal(editDistance("@kit/badge", "@kit/badgr"), 1);
    assert.deepEqual(closeNames("@kit/badgr", ["@kit/badge", "@kit/chart"]), ["close to @kit/badge, which is listed"]);
    assert.deepEqual(closeNames("@compmd/tabs", []), ["in @compmd, one of CompMD's own scopes"]);
    assert.deepEqual(closeNames("@kit/labels", ["@kit/badge"]), []);
  });
});

describe("checkListing", () => {
  it("passes a pack that builds an entry, and shows what it says", async () => {
    const findings = await checkListing(BASE, listing("@kit/badge", "@kit/labels"), source);
    assert.deepEqual(findings.errors, []);
    assert.deepEqual(findings.flags, []);
    assert.deepEqual(findings.entries.map(({ name, version }) => `${name}@${version}`), ["@kit/labels@1.0.0"]);
    const comment = commentOf(findings);
    assert.ok(comment.startsWith(MARKER));
    assert.match(comment, /The listing's checks pass/);
    assert.match(comment, /### @kit\/labels 1\.0\.0\n\ntext · MIT\n\n- `badge`: `tone`/);
  });

  it("refuses a pack without the keyword or an SPDX licence, one whose demo doesn't process, and one npm doesn't have", async () => {
    const findings = await checkListing(BASE, listing("@kit/badge", "@kit/loose", "@kit/missing", "@kit/stage"), source);
    assert.deepEqual(findings.errors, [
      "@kit/loose@1.0.0: its package.json's keywords don't have `compmd-pack`",
      "@kit/loose@1.0.0: its licence, Whatever, isn't an SPDX licence",
      "@kit/missing: npm has no version of it that isn't deprecated",
      ...findings.errors.slice(3),
    ]);
    assert.match(findings.errors[3] ?? "", /^@kit\/stage@1\.0\.0: its demo doesn't process with the pack: F002/);
    assert.match(commentOf(findings), /found \d+ errors/);
  });

  it("flags a name close to a listed one and one in CompMD's scopes, without refusing them", async () => {
    const findings = await checkListing(BASE, listing("@comp-markdown/shelf", "@kit/badge", "@kit/badgr"), source);
    assert.deepEqual(findings.errors, []);
    assert.deepEqual(findings.flags, ["@comp-markdown/shelf: in @comp-markdown, one of CompMD's own scopes", "@kit/badgr: close to @kit/badge, which is listed"]);
  });
});
