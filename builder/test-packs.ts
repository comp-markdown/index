// The packs the builder's tests serve (`test-registry.ts`): a pack each way an entry can be made or refused.

import type { ServedVersion } from "./test-registry.ts";

/** When the tests' builds run. */
export const NOW = "2026-12-02T09:00:00.000Z";

/** The first bytes of a PNG, which is all the builder looks at. */
export const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);

/** What a test changes of `badge`: its files, its `package.json`'s fields, its demo's text. */
export interface BadgeChanges {
  files?: Record<string, string | Uint8Array>;
  manifest?: Record<string, unknown>;
  demo?: string;
}

/**
 * A pack of one `compmd` definition, `badge` (`@kit/badge` unless `manifest` names another), with a demo whose example
 * reads `data/stops.csv`.
 */
export function badge(version: string, changes: BadgeChanges = {}): ServedVersion {
  const manifest = {
    name: "@kit/badge",
    version,
    description: "A small label.\nWith a second line.",
    license: "MIT",
    repository: { type: "git", url: "git+https://github.com/kit/badge.git" },
    keywords: ["compmd", "compmd-pack"],
    compmd: { document: "./index.comp.md", category: "text", demo: "./demo.comp.md", preview: "./preview.png" },
    ...changes.manifest,
  };
  const document = [
    "---",
    "md:",
    "  export:",
    `    pack: "${manifest.name}"`,
    `    version: "${version}"`,
    "    names: [badge]",
    "---",
    "",
    "```compmd component=badge",
    "doc: A small label.",
    "params:",
    "  tone:",
    "    type: string?",
    "    doc: Its colour.",
    "---",
    "**{{md.fallback}}**",
    "```",
    "",
  ].join("\n");
  const demo = [
    "---",
    "md:",
    "  import:",
    `    - from: "${manifest.name}@1"`,
    "      names: [badge]",
    "---",
    "",
    ":badge[New]",
    "",
    "````compmd {render=both}",
    "---",
    "md:",
    "  import:",
    `    - from: "${manifest.name}@1"`,
    "      names: [badge]",
    "  data:",
    "    - from: ./data/stops.csv",
    "      as: stops",
    "---",
    "",
    ":badge[{{md.data.stops[0].name}}]",
    "````",
    "",
  ].join("\n");
  return {
    files: { "package.json": JSON.stringify(manifest), "index.comp.md": document, "demo.comp.md": changes.demo ?? demo, "data/stops.csv": "name\nQuay\n", "README.md": "# Badge\n", "preview.png": PNG, ...changes.files },
  };
}

/**
 * A pack whose `compmd` field is its string form, naming the document alone, which exports its own `plain` and a
 * built module's `dial`, imported from its file with a signature fence.
 */
export const plain: ServedVersion = {
  files: {
    "package.json": JSON.stringify({ name: "@kit/plain", version: "1.0.0", compmd: { document: "./plain.comp.md", preview: "./preview.png" } }),
    "preview.png": PNG,
    "plain.comp.md": [
      "---",
      "md:",
      "  import:",
      "    - from: ./dist/dial.js",
      "      names: [dial]",
      "  export:",
      '    pack: "@kit/plain"',
      '    version: "1.0.0"',
      "    names: [plain, dial]",
      "---",
      "",
      "```compmd component=plain",
      "---",
      "Plain.",
      "```",
      "",
      "```compmd component=dial signature",
      "doc: A dial.",
      "params:",
      "  value:",
      "    type: number",
      "```",
      "",
    ].join("\n"),
    "dist/dial.js": "export default function dial() {}\n",
  },
};

/** A file that isn't UTF-8, so the pack's files have it as bytes, as they have a PDF. */
export const OLD_SKETCH = Uint8Array.from([0xff, 0xfe, 0x00, 0x01]);

/**
 * A pack of a built module's `sketch`, whose `src` is a writable file param (spec §7.3), with a demo whose example
 * draws `files/plan.sketch` and `files/old.sketch`, files of the pack the host reads, not the processor; the second
 * one's bytes aren't text.
 */
export const sketch: ServedVersion = {
  files: {
    "package.json": JSON.stringify({ name: "@kit/sketch", version: "1.0.0", compmd: { document: "./index.comp.md", demo: "./demo.comp.md", preview: "./preview.png", spec: "1.2" } }),
    "preview.png": PNG,
    "index.comp.md": [
      "---",
      "md:",
      "  import:",
      "    - from: ./dist/sketch.js",
      "      names: [sketch]",
      "  export:",
      '    pack: "@kit/sketch"',
      '    version: "1.0.0"',
      "    names: [sketch]",
      "---",
      "",
      "```compmd component=sketch signature",
      "doc: A drawing the reader draws.",
      "params:",
      "  src:",
      "    type: file",
      "    write: true",
      "    accept: [.sketch]",
      "```",
      "",
    ].join("\n"),
    "dist/sketch.js": "export default function sketch() {}\n",
    "demo.comp.md": [
      "A drawing:",
      "",
      "````compmd {render=both}",
      "---",
      "md:",
      "  import:",
      '    - from: "@kit/sketch@1"',
      "      names: [sketch]",
      "---",
      "",
      ":: sketch[A plan] {src=./files/plan.sketch}",
      "",
      ":: sketch[Last year's plan] {src=./files/old.sketch}",
      "````",
      "",
    ].join("\n"),
    "files/plan.sketch": '{"lines":[]}\n',
    "files/old.sketch": OLD_SKETCH,
  },
};

/** A pack whose document uses a component nothing gives: F002. */
export const unprocessable: ServedVersion = {
  files: {
    "package.json": JSON.stringify({ name: "@kit/bad", version: "1.0.0", compmd: { document: "./index.comp.md" } }),
    "index.comp.md": '---\nmd:\n  export:\n    pack: "@kit/bad"\n    version: "1.0.0"\n    names: [bad]\n---\n\n```compmd component=bad\n---\n:: nothing-gives-this\n```\n',
  },
};
