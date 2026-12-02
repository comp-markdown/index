// Names a reviewer looks at twice (docs/pack-index.md, decision 10): close to a listed pack's by spelling, or in one
// of CompMD's own scopes. Flagged for the maintainer, never refused.

/** CompMD's own scopes: a pack in one is CompMD's. */
export const COMPMD_SCOPES = ["@comp-markdown", "@compmd"];

/** The number of single-letter edits from `a` to `b`. */
export function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min((previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
}

/**
 * Why `name`, a pack added to the listing, is flagged: each listed name it is one or two edits from, and a scope of
 * CompMD's; empty when nothing is close.
 */
export function closeNames(name: string, listed: readonly string[]): string[] {
  const flags = listed.filter((other) => other !== name && editDistance(name, other) <= 2).map((other) => `close to ${other}, which is listed`);
  const scope = name.split("/")[0] ?? "";
  if (COMPMD_SCOPES.includes(scope)) flags.push(`in ${scope}, one of CompMD's own scopes`);
  return flags;
}
