import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { countDownloads, countsDue, downloadsOf, type Downloads } from "./downloads.ts";
import { lastDownloads, packsList } from "./lists.ts";

const API = "https://downloads.test/";
const NOW = "2026-12-05T09:00:00.000Z";

/** A downloads API that counts each pack of `counts` a week and four weeks of it, and fails for any other. */
function downloadsApi(counts: Record<string, number>): typeof globalThis.fetch {
  return (input) => {
    const found = /^https:\/\/downloads\.test\/downloads\/point\/(last-week|last-month)\/(.+)$/.exec(String(input));
    const weekly = found ? counts[found[2] ?? ""] : undefined;
    if (!found || weekly === undefined) return Promise.resolve(new Response(JSON.stringify({ error: "package not found" }), { status: 404 }));
    return Promise.resolve(Response.json({ downloads: found[1] === "last-week" ? weekly : weekly * 4, package: found[2] }));
  };
}

describe("a pack's downloads", () => {
  it("are its last week's and last month's, from npm's downloads API", async () => {
    assert.deepEqual(await downloadsOf("@kit/badge", API, downloadsApi({ "@kit/badge": 12 })), { week: 12, month: 48 });
    await assert.rejects(downloadsOf("@kit/none", API, downloadsApi({})), /answered 404/);
    const countless: typeof globalThis.fetch = () => Promise.resolve(Response.json({ error: "no count" }));
    await assert.rejects(downloadsOf("@kit/badge", API, countless), /gave no count/);
  });

  it("are counted again once a day", () => {
    assert.equal(countsDue(undefined, NOW), true);
    assert.equal(countsDue("2026-12-04T09:00:00.000Z", NOW), true);
    assert.equal(countsDue("2026-12-05T08:00:00.000Z", NOW), false);
  });

  it("keep the last count of a pack npm doesn't answer for, and say why", async () => {
    const last = { counts: new Map<string, Downloads>([["@kit/old", { week: 3, month: 9 }]]), counted: "2026-12-03T09:00:00.000Z" };
    const counted = await countDownloads(["@kit/badge", "@kit/old", "@kit/new"], last, API, downloadsApi({ "@kit/badge": 12 }), NOW);
    assert.deepEqual([...counted.counts], [["@kit/badge", { week: 12, month: 48 }], ["@kit/old", { week: 3, month: 9 }]]);
    assert.equal(counted.counted, NOW);
    assert.deepEqual(counted.kept.map(({ pack }) => pack), ["@kit/old", "@kit/new"]);
  });

  it("aren't fetched within a day of the last count, and leave out a pack no longer listed", async () => {
    const last = { counts: new Map<string, Downloads>([["@kit/badge", { week: 3, month: 9 }], ["@kit/gone", { week: 1, month: 1 }]]), counted: "2026-12-05T08:00:00.000Z" };
    const nothing: typeof globalThis.fetch = () => Promise.reject(new Error("not asked"));
    const counted = await countDownloads(["@kit/badge"], last, API, nothing, NOW);
    assert.deepEqual([...counted.counts], [["@kit/badge", { week: 3, month: 9 }]]);
    assert.equal(counted.counted, "2026-12-05T08:00:00.000Z");
  });

  it("are written in packs.json, and read back from it", () => {
    const entry = { format: 1 as const, name: "@kit/badge", version: "1.0.0", components: [] };
    const list = packsList([entry], NOW, { counts: new Map([["@kit/badge", { week: 12, month: 48 }]]), counted: NOW });
    assert.deepEqual(list.packs[0]?.downloads, { week: 12, month: 48 });
    assert.equal(list.downloadsCounted, NOW);
    const read = lastDownloads(JSON.stringify(list));
    assert.deepEqual([...read.counts], [["@kit/badge", { week: 12, month: 48 }]]);
    assert.equal(read.counted, NOW);
    assert.deepEqual(lastDownloads(undefined), { counts: new Map(), counted: undefined });
    assert.equal(packsList([entry], NOW).downloadsCounted, undefined);
  });
});
