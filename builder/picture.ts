// A pack's picture, kept only when it is an image within the limits (the registry companion, sections 2 and 6.7).

/** The largest picture kept, in bytes. */
export const MAX_PICTURE_BYTES = 200 * 1024;

/** What `bytes` are, by their first bytes: a PNG, WebP or JPEG; `undefined` for anything else. */
export function pictureKind(bytes: Uint8Array): "png" | "webp" | "jpeg" | undefined {
  const starts = (...expected: number[]) => expected.every((byte, index) => bytes[index] === byte);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (starts(0xff, 0xd8, 0xff)) return "jpeg";
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "webp";
  return undefined;
}

/** Why `bytes` can't be a pack's picture; `undefined` when they can. */
export function pictureProblem(bytes: Uint8Array | undefined): string | undefined {
  if (bytes === undefined) return "it isn't in the pack";
  if (pictureKind(bytes) === undefined) return "it isn't a PNG, WebP or JPEG file";
  if (bytes.length > MAX_PICTURE_BYTES) return `it is ${String(bytes.length)} bytes, over ${String(MAX_PICTURE_BYTES)}`;
  return undefined;
}
