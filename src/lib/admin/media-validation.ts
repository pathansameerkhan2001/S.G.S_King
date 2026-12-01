export type MediaKind = "image" | "video";

export type MediaSignature = {
  kind: MediaKind;
  type: string;
  ext: string;
  test: (bytes: Uint8Array) => boolean;
};

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  Array.from(bytes.subarray(start, end))
    .map((b) => String.fromCharCode(b))
    .join("");

const MP4_BRANDS = new Set([
  "isom",
  "iso2",
  "iso3",
  "iso4",
  "iso5",
  "iso6",
  "mp41",
  "mp42",
  "avc1",
  "M4V ",
  "M4VH",
  "M4VP",
  "f4v ",
  "dash",
]);

/** Accepted image and video types, identified by file signature (magic bytes), not file extension. */
export const MEDIA_SIGNATURES: MediaSignature[] = [
  {
    kind: "image",
    type: "image/jpeg",
    ext: "jpg",
    test: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    kind: "image",
    type: "image/png",
    ext: "png",
    test: (b) =>
      b.length >= 8 &&
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47 &&
      b[4] === 0x0d &&
      b[5] === 0x0a &&
      b[6] === 0x1a &&
      b[7] === 0x0a,
  },
  {
    kind: "image",
    type: "image/webp",
    ext: "webp",
    test: (b) => b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP",
  },
  {
    kind: "image",
    type: "image/gif",
    ext: "gif",
    test: (b) => b.length >= 6 && (ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a"),
  },
  {
    kind: "image",
    type: "image/avif",
    ext: "avif",
    test: (b) => b.length >= 12 && ascii(b, 4, 8) === "ftyp" && /^avi[fs]$/.test(ascii(b, 8, 12)),
  },
  {
    kind: "video",
    type: "video/mp4",
    ext: "mp4",
    test: (b) => b.length >= 12 && ascii(b, 4, 8) === "ftyp" && MP4_BRANDS.has(ascii(b, 8, 12)),
  },
  {
    kind: "video",
    type: "video/webm",
    ext: "webm",
    test: (b) =>
      b.length >= 12 &&
      b[0] === 0x1a &&
      b[1] === 0x45 &&
      b[2] === 0xdf &&
      b[3] === 0xa3 &&
      ascii(b, 4, Math.min(b.length, 64)).includes("webm"),
  },
];

export function detectMediaSignature(bytes: Uint8Array, allowedKinds: MediaKind[] = ["image"]): MediaSignature | null {
  const match = MEDIA_SIGNATURES.find((sig) => allowedKinds.includes(sig.kind) && sig.test(bytes));
  return match ?? null;
}

export function mediaKindFromKey(key: string): MediaKind {
  return /\.(mp4|webm)$/i.test(key) ? "video" : "image";
}
