import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Entry, EntryComponent, EntryFunction } from "./entry.ts";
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

  it("names the components on a shared card on it, with their keywords, and gives them no summary of their own", () => {
    const qr = entry(
      "0.2.0",
      [component("qr-code", { keywords: ["qr", "link"] }), component("qr-wifi", { keywords: ["qr", "wifi"] }), component("qr-event", { keywords: ["calendar"] }), component("note")],
      { keywords: ["print"], cards: { "qr-code": ["qr-wifi", "qr-event"] } },
    );
    assert.deepEqual(packsList([qr], NOW).packs[0]?.componentSummaries, [
      { name: "qr-code", also: ["qr-wifi", "qr-event"], keywords: ["qr", "link", "wifi", "calendar", "print"] },
      { name: "note", keywords: ["print"] },
    ]);
  });
});

const fn = (name: string, doc: string | null = null): EntryFunction => ({ name, signature: { params: [], returns: "string", doc } });

describe("packsList's functions", () => {
  it("gives the newest version's function names, and each with its doc's first line", () => {
    const newest = entry("1.1.0", [component("tabs")], { functions: [fn("label", "The tab's label.\nMore."), fn("count")] });
    const older = entry("1.0.0", [component("tabs")], { functions: [fn("old")] });
    const [listed] = packsList([older, newest], NOW).packs;
    assert.deepEqual(listed?.functions, ["label", "count"]);
    assert.deepEqual(listed?.functionSummaries, [{ name: "label", summary: "The tab's label." }, { name: "count" }]);
  });

  it("gives neither key for a pack whose newest version exports none", () => {
    const newest = entry("1.1.0", [component("tabs")]);
    const older = entry("1.0.0", [component("tabs")], { functions: [fn("old")] });
    const [listed] = packsList([older, newest], NOW).packs;
    assert.equal(listed !== undefined && "functions" in listed, false);
    assert.equal(listed !== undefined && "functionSummaries" in listed, false);
  });
});
