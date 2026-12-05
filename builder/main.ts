// The builder, as the workflow runs it: `node builder/main.ts site/v1`. Reads `listing.json` beside it and npm,
// writes the index under the folder given, and prints its report as Markdown (the run's summary).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { initSync } from "@compmd/processor";
import { DEFAULT_MAX_PACK_SIZE } from "@compmd/registry";
import { buildIndex, reportText } from "./build.ts";
import { NPM_DOWNLOADS } from "./downloads.ts";
import { readListing } from "./listing.ts";

const NPM = "https://registry.npmjs.org/";

const root = process.argv[2];
if (root === undefined) {
  console.error("Usage: node builder/main.ts <the index's root folder, such as site/v1>");
  process.exit(1);
}
initSync({ module: readFileSync(new URL(import.meta.resolve("@compmd/processor/compmd_wasm_bg.wasm"))) });
const listing = readListing(readFileSync(join(import.meta.dirname, "../listing.json"), "utf8"));
const report = await buildIndex(root, listing, { registry: NPM, fetch: globalThis.fetch.bind(globalThis), maxPackSize: DEFAULT_MAX_PACK_SIZE, now: new Date().toISOString(), downloadsApi: NPM_DOWNLOADS });
console.log(reportText(report));
