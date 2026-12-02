// A listing pull request's checks, as its workflow runs them: `node builder/check-main.ts <main's listing.json> <the
// pull request's listing.json> <the comment's file>`. Writes the comment, prints it, and exits 1 on any error. It reads
// the pull request's listing as data; it runs nothing of the pull request.

import { readFileSync, writeFileSync } from "node:fs";
import { initSync } from "@compmd/processor";
import { DEFAULT_MAX_PACK_SIZE } from "@compmd/registry";
import { checkListing, commentOf } from "./check-listing.ts";

const [base, head, comment] = process.argv.slice(2);
if (base === undefined || head === undefined || comment === undefined) {
  console.error("Usage: node builder/check-main.ts <main's listing.json> <the pull request's listing.json> <the comment's file>");
  process.exit(2);
}
initSync({ module: readFileSync(new URL(import.meta.resolve("@compmd/processor/compmd_wasm_bg.wasm"))) });
const findings = await checkListing(readFileSync(base, "utf8"), readFileSync(head, "utf8"), {
  registry: "https://registry.npmjs.org/",
  fetch: globalThis.fetch.bind(globalThis),
  maxPackSize: DEFAULT_MAX_PACK_SIZE,
  now: new Date().toISOString(),
});
const text = commentOf(findings);
writeFileSync(comment, text);
console.log(text);
process.exitCode = findings.errors.length === 0 ? 0 : 1;
