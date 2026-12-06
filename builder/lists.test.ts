import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Entry, EntryComponent } from "./entry.ts";
import { packsList } from "./lists.ts";

const NOW = "2026-12-06T00:00:00.000Z";

const component = (name: string, signature: Record<string, unknown> = {}): EntryComponent => ({ name, kind: "compmd", signature: { params: [], slots: null, headings: "relative", ...signature } });

const entry = (version: string, components: EntryComponent[], more: Partial<Entry> = {}): Entry => ({ format: 1, name: "@kit/tabs", version, components, ...more });

describe("packsList's componentSummaries", () => {
  it("gives each component with no parent of the newest version, its parts named on it, with its doc's first line, picture, category and keywords", () => {
    const newest = entry(
      "1.1.0",
      [
        component("tabs", { doc: "Panels, one shown at a time.\nMore.", category: "layout", keywords: ["panels", "switch"] }),
        component("tab", { doc: "One panel.", parent: "tabs" }),
        component("note", { category: "Not A Label" }),
      ],
      { keywords: ["compmd", "compmd-pack", "switch", "ui"], previews: { tabs: "previews/tabs.png", tab: "previews/tab.png" } },
    );
    const older = entry("1.0.0", [component("old")]);
    const [listed] = packsList([older, newest], NOW).packs;
    assert.deepEqual(listed?.componentSummaries, [
      { name: "tabs", summary: "Panels, one shown at a time.", preview: "packs/@kit/tabs/1.1.0/previews/tabs.png", category: "layout", parts: ["tab"], keywords: ["panels", "switch", "ui"] },
      { name: "note", keywords: ["switch", "ui"] },
    ]);
  });

  it("reads parent, category and keywords from the component itself in an entry written before signatures gave them", () => {
    const old = entry("1.0.0", [
      { ...component("tabs"), category: "layout", keywords: ["panels"] } as EntryComponent,
      { ...component("tab"), parent: "tabs" } as EntryComponent,
    ]);
    assert.deepEqual(packsList([old], NOW).packs[0]?.componentSummaries, [{ name: "tabs", category: "layout", parts: ["tab"], keywords: ["panels"] }]);
  });
});
