import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { repositoryUrl } from "./entry.ts";
import { readListing } from "./listing.ts";
import { pictureKind, pictureProblem } from "./picture.ts";
import { newestFirst } from "./semver.ts";

describe("newestFirst", () => {
  it("orders versions as semver does, a prerelease before its release, numbers below words", () => {
    assert.deepEqual(newestFirst(["0.9.0", "1.0.0-rc.2", "1.0.0", "1.0.0-rc.10", "0.10.0", "1.0.0-beta"]), ["1.0.0", "1.0.0-rc.10", "1.0.0-rc.2", "1.0.0-beta", "0.10.0", "0.9.0"]);
  });
});

describe("pictureKind and pictureProblem", () => {
  it("know a PNG, WebP and JPEG by their first bytes, and nothing else", () => {
    assert.equal(pictureKind(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "png");
    assert.equal(pictureKind(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])), "jpeg");
    assert.equal(pictureKind(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ")), "webp");
    assert.equal(pictureKind(new TextEncoder().encode("<svg/>")), undefined);
  });

  it("refuse a picture that is missing, of another type or over 200 KB", () => {
    assert.equal(pictureProblem(undefined), "it isn't in the pack");
    assert.equal(pictureProblem(new TextEncoder().encode("<svg/>")), "it isn't a PNG, WebP or JPEG file");
    const large = new Uint8Array(300 * 1024);
    large.set([0xff, 0xd8, 0xff]);
    assert.match(pictureProblem(large) ?? "", /over 204800/);
  });
});

describe("repositoryUrl", () => {
  it("gives a package.json's repository as a URL", () => {
    assert.equal(repositoryUrl({ type: "git", url: "git+https://github.com/kit/charts.git" }), "https://github.com/kit/charts");
    assert.equal(repositoryUrl("github:kit/charts"), "https://github.com/kit/charts");
    assert.equal(repositoryUrl("kit/charts"), "https://github.com/kit/charts");
    assert.equal(repositoryUrl(undefined), undefined);
  });
});

describe("readListing", () => {
  it("reads the listed and withdrawn packs, and refuses another format or a pack without its name or reason", () => {
    assert.deepEqual(readListing('{"format":1,"packs":[{"name":"@kit/a","listed":"2026-12-01","by":"x"}],"withdrawn":[{"name":"@kit/b","reason":"Asked."}]}'), {
      packs: [{ name: "@kit/a" }],
      withdrawn: [{ name: "@kit/b", reason: "Asked." }],
    });
    assert.throws(() => readListing('{"format":2,"packs":[]}'), /format 2/);
    assert.throws(() => readListing('{"format":1,"packs":[{}]}'), /no name/);
    assert.throws(() => readListing('{"format":1,"packs":[],"withdrawn":[{"name":"@kit/b"}]}'), /no reason/);
  });
});
