// A registry for the builder's tests, speaking npm's protocol: each pack's full metadata, and its tarballs, made from
// files given in the test as `npm pack` makes them (a gzipped tar, each file under `package/`).

import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";

/** A version as the registry serves it. */
export interface ServedVersion {
  files: Record<string, string | Uint8Array>;
  /** Its deprecation message. */
  deprecated?: string;
  /** Its bytes changed after its integrity was published. */
  corrupt?: boolean;
  /** The unpacked size its metadata states; its files' size when not given. */
  unpackedSize?: number;
}

/** Packs by name, each version by its number. */
export type Catalog = Record<string, Record<string, ServedVersion>>;

export interface TestRegistry {
  url: string;
  close(): Promise<void>;
}

/** A ustar header for a file of `size` bytes at `path`. */
function header(path: string, size: number): Buffer {
  const block = Buffer.alloc(512);
  const field = (offset: number, length: number, value: string) => block.write(value, offset, length, "ascii");
  field(0, 100, path);
  field(100, 8, "0000644\0");
  field(108, 8, "0000000\0");
  field(116, 8, "0000000\0");
  field(124, 12, `${size.toString(8).padStart(11, "0")}\0`);
  field(136, 12, "00000000000\0");
  field(148, 8, "        ");
  field(156, 1, "0");
  field(257, 6, "ustar\0");
  field(263, 2, "00");
  const sum = block.reduce((total, byte) => total + byte, 0);
  field(148, 8, `${sum.toString(8).padStart(6, "0")}\0 `);
  return block;
}

/** The tarball of `files`, as `npm pack` writes one. */
export function tarballOf(files: Record<string, string | Uint8Array>): Buffer {
  const parts = Object.entries(files).flatMap(([path, content]) => {
    const bytes = Buffer.from(content);
    return [header(`package/${path}`, bytes.length), bytes, Buffer.alloc((512 - (bytes.length % 512)) % 512)];
  });
  return gzipSync(Buffer.concat([...parts, Buffer.alloc(1024)]));
}

const integrityOf = (bytes: Buffer): string => `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
const sizeOf = (files: Record<string, string | Uint8Array>): number => Object.values(files).reduce((total, content) => total + Buffer.from(content).length, 0);

/** A registry serving `catalog` on a free port of 127.0.0.1; each version published on 2026-12-01, a minute apart. */
export async function testRegistry(catalog: Catalog): Promise<TestRegistry> {
  let url = "";
  const tarballs = new Map<string, Buffer>(Object.entries(catalog).flatMap(([name, versions]) => Object.entries(versions).map(([version, served]) => [`${name}/${version}`, tarballOf(served.files)] as const)));
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
    const answer = (status: number, body: string | Buffer, type: string) => response.writeHead(status, { "content-type": type }).end(body);
    const tarball = /^\/tarballs\/(.+)$/.exec(path);
    if (tarball) {
      const bytes = tarballs.get(tarball[1] ?? "");
      if (!bytes) return answer(404, "not found", "text/plain");
      const [name, version] = [(tarball[1] ?? "").replace(/\/[^/]+$/, ""), (tarball[1] ?? "").replace(/^.*\//, "")];
      const served = Buffer.from(bytes);
      if (catalog[name]?.[version]?.corrupt) served[served.length - 1] = (served.at(-1) ?? 0) ^ 0xff;
      return answer(200, served, "application/octet-stream");
    }
    const name = path.slice(1);
    const versions = catalog[name];
    if (!versions) return answer(404, JSON.stringify({ error: "Not found" }), "application/json");
    const entries = Object.entries(versions);
    const metadata = {
      name,
      versions: Object.fromEntries(
        entries.map(([version, served]) => {
          const bytes = tarballs.get(`${name}/${version}`) as Buffer;
          const dist = { tarball: `${url}tarballs/${name}/${version}`, integrity: integrityOf(bytes), unpackedSize: served.unpackedSize ?? sizeOf(served.files) };
          return [version, { name, version, dist, ...(served.deprecated === undefined ? {} : { deprecated: served.deprecated }) }];
        }),
      ),
      time: Object.fromEntries(entries.map(([version], index) => [version, `2026-12-01T00:${String(index).padStart(2, "0")}:00.000Z`])),
    };
    const accept = request.headers.accept ?? "";
    answer(200, JSON.stringify(metadata), accept.includes("install-v1") ? "application/vnd.npm.install-v1+json" : "application/json");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}/`;
  return {
    url,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          resolve();
        });
        server.closeAllConnections();
      }),
  };
}
