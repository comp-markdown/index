// What an entry keeps of a pack's shared cards, its `compmd` object's `cards` (the registry companion, sections 2 and
// 6.7): kinds of one component, named on its card in a list of components.

import type { EntryComponent } from "./entry.ts";

/** A component the list of components can show: one its document exports that names no `parent` (spec §7.3). */
const listable = (components: readonly EntryComponent[]): Set<string> =>
  new Set(components.filter(({ signature }) => typeof (signature as { parent?: unknown } | undefined)?.parent !== "string").map(({ name }) => name));

/**
 * The cards `cards` shares, as an entry keeps them: each card's component one the list shows, and on it the others the
 * list shows that have no card of their own and are on no card before it. A name left out, or a card left with none on
 * it, adds a line to `notes`. `undefined` when none is left.
 *
 * @example
 * sharedCards({ "qr-code": ["qr-wifi", "qr-code"] }, components, notes); // { "qr-code": ["qr-wifi"] }
 */
export function sharedCards(cards: unknown, components: readonly EntryComponent[], notes: string[]): Record<string, string[]> | undefined {
  if (typeof cards !== "object" || cards === null || Array.isArray(cards)) return undefined;
  const shown = listable(components);
  const named = Object.entries(cards as Record<string, unknown>);
  const owners = new Set(named.map(([owner]) => owner).filter((owner) => shown.has(owner)));
  const placed = new Set<string>();
  const kept: Record<string, string[]> = {};
  for (const [owner, names] of named) {
    if (!owners.has(owner)) {
      notes.push(`the card of ${owner} is left out: the entry lists no such component, or it names a parent`);
      continue;
    }
    const on: string[] = [];
    for (const name of Array.isArray(names) ? (names as unknown[]) : []) {
      if (typeof name === "string" && shown.has(name) && !owners.has(name) && !placed.has(name)) {
        on.push(name);
        placed.add(name);
      } else notes.push(`${String(name)} is left off the card of ${owner}: the entry lists no such component, it names a parent, it has a card of its own, or it is on a card already`);
    }
    if (on.length > 0) kept[owner] = on;
    else notes.push(`the card of ${owner} is left out: no component is left on it`);
  }
  return Object.keys(kept).length > 0 ? kept : undefined;
}
