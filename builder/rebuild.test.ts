import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { rebuildOf } from "./rebuild.ts";

describe("rebuildOf", () => {
  it("gives each version named, apart by any spaces, and none for nothing", () => {
    assert.deepEqual([...rebuildOf(" @kit/badge@1.0.0\n@kit/plain@0.2.1 ")], ["@kit/badge@1.0.0", "@kit/plain@0.2.1"]);
    assert.deepEqual([...rebuildOf("")], []);
  });

  it("refuses what isn't a pack's name and version", () => {
    assert.throws(() => rebuildOf("@kit/badge"), /--rebuild: @kit\/badge isn't a pack's <name>@<version>/);
    assert.throws(() => rebuildOf("badge@1.0.0"), /badge@1\.0\.0/);
    assert.throws(() => rebuildOf("@kit/../x@1.0.0"), /@kit\/\.\.\/x@1\.0\.0/);
  });
});
