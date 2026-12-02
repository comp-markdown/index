// Versions in semver's order, which `packs.json` lists them in, newest first (the registry companion, section 6.3).

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** Compares two prerelease identifiers as semver does: numbers below words, numbers by value, words by text. */
function compareIdentifier(a: string, b: string): number {
  const [numberA, numberB] = [/^\d+$/.test(a), /^\d+$/.test(b)];
  if (numberA && numberB) return Number(a) - Number(b);
  if (numberA !== numberB) return numberA ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Below zero when `a` comes before `b` in semver's order, above zero after, zero when they are equal. A version that
 * isn't semver comes before every one that is.
 */
export function compareVersions(a: string, b: string): number {
  const [parsedA, parsedB] = [SEMVER.exec(a), SEMVER.exec(b)];
  if (!parsedA || !parsedB) return (parsedA ? 1 : 0) - (parsedB ? 1 : 0);
  for (const part of [1, 2, 3]) {
    const difference = Number(parsedA[part]) - Number(parsedB[part]);
    if (difference !== 0) return difference;
  }
  const [preA, preB] = [parsedA[4], parsedB[4]];
  if (preA === undefined || preB === undefined) return (preA === undefined ? 1 : 0) - (preB === undefined ? 1 : 0);
  const [partsA, partsB] = [preA.split("."), preB.split(".")];
  for (let index = 0; index < Math.min(partsA.length, partsB.length); index += 1) {
    const difference = compareIdentifier(partsA[index] ?? "", partsB[index] ?? "");
    if (difference !== 0) return difference;
  }
  return partsA.length - partsB.length;
}

/** `versions`, newest first. */
export const newestFirst = (versions: readonly string[]): string[] => [...versions].sort((a, b) => compareVersions(b, a));
