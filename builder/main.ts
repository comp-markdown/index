// The builder, as the workflow runs it: `node builder/main.ts site/v1 [--rebuild "<name>@<version> …"]`. Reads
// `listing.json` beside it and npm, writes the index under the folder given (the entries `--rebuild` names again,
// which an older builder got wrong), and prints its report as Markdown (the run's summary).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { initSync } from "@compmd/processor";
import { DEFAULT_MAX_PACK_SIZE } from "@compmd/registry";
import { buildIndex, reportText } from "./build.ts";
import { NPM_DOWNLOADS } from "./downloads.ts";
import { readListing } from "./listing.ts";
import type { PacksList } from "./lists.ts";
import { picturelessPacks } from "./pictureless-packs.ts";
import { rebuildOf } from "./rebuild.ts";

const NPM = "https://registry.npmjs.org/";

const { positionals, values } = parseArgs({ allowPositionals: true, options: { rebuild: { type: "string", default: "" } } });
const [root] = positionals;
if (root === undefined) {
  console.error('Usage: node builder/main.ts <the index\'s root folder, such as site/v1> [--rebuild "<name>@<version> …"]');
  process.exit(1);
}
const rebuild = rebuildOf(values.rebuild);
initSync({ module: readFileSync(new URL(import.meta.resolve("@compmd/processor/compmd_wasm_bg.wasm"))) });
const listing = readListing(readFileSync(join(import.meta.dirname, "../listing.json"), "utf8"));
const report = await buildIndex(root, listing, { registry: NPM, fetch: globalThis.fetch.bind(globalThis), maxPackSize: DEFAULT_MAX_PACK_SIZE, now: new Date().toISOString(), downloadsApi: NPM_DOWNLOADS }, rebuild);
console.log(reportText(report));
const pictureless = picturelessPacks(JSON.parse(readFileSync(join(root, "packs.json"), "utf8")) as PacksList);
if (pictureless.length > 0) {
  console.log(`\n## Listed without a picture\n\nThe index lists no pack without one (docs/pack-index.md, decision 11): ${pictureless.join(", ")}`);
  process.exitCode = 1;
}
