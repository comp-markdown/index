import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ListedPack } from "./lists.ts";
import { picturelessPacks } from "./pictureless-packs.ts";

const pack = (name: string, more: Partial<ListedPack> = {}): ListedPack => ({ name, components: [], componentSummaries: [], versions: ["1.0.0"], ...more });

describe("picturelessPacks", () => {
  it("names each listed pack without a picture, the built-ins left out", () => {
    const packs = [pack("@compmd/core", { builtIn: true }), pack("@kit/badge", { preview: "packs/@kit/badge/1.0.0/preview.png" }), pack("@kit/dial")];
    assert.deepEqual(picturelessPacks({ format: 1, generated: "2026-12-08T00:00:00.000Z", packs }), ["@kit/dial"]);
  });
});
