import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { EntryComponent } from "./entry.ts";
import { sharedCards } from "./shared-cards.ts";

const component = (name: string, signature: Record<string, unknown> = {}): EntryComponent => ({ name, kind: "compmd", signature: { params: [], slots: null, headings: "relative", ...signature } });

const COMPONENTS = [component("qr-code"), component("qr-wifi"), component("qr-event"), component("qr-place"), component("tab", { parent: "qr-code" })];

describe("sharedCards", () => {
  it("keeps each card as written, in order, with nothing to note", () => {
    const notes: string[] = [];
    assert.deepEqual(sharedCards({ "qr-code": ["qr-event", "qr-wifi"] }, COMPONENTS, notes), { "qr-code": ["qr-event", "qr-wifi"] });
    assert.deepEqual(notes, []);
  });

  it("leaves out a name the entry doesn't list, a component with a parent, a card on a card and a component on a card before, each noted", () => {
    const notes: string[] = [];
    const cards = { "qr-code": ["qr-wifi", "missing", "tab", "qr-code", "qr-event"], "qr-place": ["qr-wifi", "qr-code"] };
    assert.deepEqual(sharedCards(cards, COMPONENTS, notes), { "qr-code": ["qr-wifi", "qr-event"] });
    assert.equal(notes.length, 6);
    assert.match(notes.at(-1) ?? "", /the card of qr-place is left out: no component is left on it/);
  });

  it("leaves out a card whose component the entry doesn't list or that names a parent", () => {
    const notes: string[] = [];
    assert.equal(sharedCards({ missing: ["qr-wifi"], tab: ["qr-event"] }, COMPONENTS, notes), undefined);
    assert.equal(notes.length, 2);
  });

  it("gives none for a field that isn't a map", () => {
    for (const field of [undefined, null, "qr-code", ["qr-code"]]) assert.equal(sharedCards(field, COMPONENTS, []), undefined);
  });

  it("reads a card's list that isn't a list as none on it", () => {
    const notes: string[] = [];
    assert.equal(sharedCards({ "qr-code": "qr-wifi" }, COMPONENTS, notes), undefined);
    assert.deepEqual(notes, ["the card of qr-code is left out: no component is left on it"]);
  });
});
