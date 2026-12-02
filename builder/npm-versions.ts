// A pack's versions as its registry publishes them (docs/pack-index.md, decision 16): npm's full metadata, which has
// each version's publish time and deprecation besides its tarball and integrity.

/** A published version of a pack. */
export interface PublishedVersion {
  version: string;
  tarball: string;
  integrity?: string;
  unpackedSize?: number;
  /** When the registry says it was published, RFC 3339. */
  published?: string;
  /** The registry's deprecation message, when it deprecates the version. */
  deprecated?: string;
}

/** How the builder reaches a registry: `fetch`, or a test's. */
export type Fetch = (url: string, init?: { headers?: Record<string, string> }) => Promise<Response>;

interface Metadata {
  versions?: Record<string, { dist?: { tarball?: string; integrity?: string; unpackedSize?: number }; deprecated?: string }>;
  time?: Record<string, string>;
}

/**
 * Every version of `name` the registry at `registry` (ending in `/`) publishes; none when it doesn't have the pack.
 *
 * @throws Error when the registry answers anything but the metadata or not found.
 */
export async function publishedVersions(registry: string, name: string, fetcher: Fetch): Promise<PublishedVersion[]> {
  const response = await fetcher(`${registry}${name.replace("/", "%2f")}`, { headers: { accept: "application/json" } });
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`${registry} answered ${String(response.status)} for ${name}`);
  const metadata = (await response.json()) as Metadata;
  return Object.entries(metadata.versions ?? {}).flatMap(([version, { dist, deprecated }]) => {
    if (typeof dist?.tarball !== "string") return [];
    const published = metadata.time?.[version];
    return [
      {
        version,
        tarball: dist.tarball,
        ...(typeof dist.integrity === "string" ? { integrity: dist.integrity } : {}),
        ...(typeof dist.unpackedSize === "number" ? { unpackedSize: dist.unpackedSize } : {}),
        ...(typeof published === "string" ? { published } : {}),
        ...(typeof deprecated === "string" && deprecated !== "" ? { deprecated } : {}),
      },
    ];
  });
}
