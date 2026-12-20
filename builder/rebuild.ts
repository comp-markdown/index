// The entries a run writes again (`--rebuild`, the workflow's `rebuild` input): those an older builder got wrong.

import { isListedName, isListedVersion } from "@compmd/registry";

/**
 * The versions `text` names, `<name>@<version>` apart by spaces, each as the builder knows it.
 *
 * @throws Error naming the first that isn't a pack's name and version the index could list.
 * @example
 * rebuildOf("@comp-markdown/excalidraw@1.0.0 @comp-markdown/embed-pdf@0.1.0"); // Set { "@comp-markdown/excalidraw@1.0.0", … }
 */
export function rebuildOf(text: string): Set<string> {
  const named = text.split(/\s+/).filter((word) => word !== "");
  for (const id of named) {
    const at = id.lastIndexOf("@");
    if (at <= 0 || !isListedName(id.slice(0, at)) || !isListedVersion(id.slice(at + 1))) throw new Error(`--rebuild: ${id} isn't a pack's <name>@<version>`);
  }
  return new Set(named);
}
