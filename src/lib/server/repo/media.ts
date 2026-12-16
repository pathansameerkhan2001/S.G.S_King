import "server-only";

import { randomUUID } from "node:crypto";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3ServiceException,
  type _Object,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { detectMediaSignature, mediaKindFromKey, type MediaKind } from "@/lib/admin/media-validation";
import { resolveHeroSliderConfig } from "@/lib/storefront/cms";

import { bucket, s3Client } from "../aws";
import { getAwsDataConfig } from "../env";

import { listCategories, listCombos, listProducts } from "./catalog";
import { ConflictError } from "./dynamo";
import { readDoc } from "./documents";

export const mediaFolders = ["products", "combos", "categories", "homepage", "reviews"] as const;
export type MediaFolder = (typeof mediaFolders)[number];

export type MediaItem = {
  key: string;
  folder: string;
  name: string;
  kind: MediaKind;
  size: number;
  uploadedAt: string;
  url: string;
};

export class UploadError extends Error {}

export async function uploadMedia(
  file: File,
  folder: MediaFolder,
  uploadedBy: string,
  allowedKinds: MediaKind[] = ["image"],
): Promise<{ key: string; kind: MediaKind }> {
  const { maxUploadBytes, maxVideoUploadBytes } = getAwsDataConfig();
  if (file.size === 0) throw new UploadError("The file is empty.");

  const maxBytesForRequest = allowedKinds.includes("video") ? maxVideoUploadBytes : maxUploadBytes;
  if (file.size > maxBytesForRequest) {
    throw new UploadError(`Files must be ${Math.round(maxBytesForRequest / 1024 / 1024)} MB or smaller.`);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = detectMediaSignature(buffer, allowedKinds);
  if (!detected) {
    if (allowedKinds.includes("video") && !allowedKinds.includes("image")) {
      throw new UploadError("Only MP4 and WebM videos are allowed.");
    }
    if (allowedKinds.includes("video")) {
      throw new UploadError("Only JPEG, PNG, WebP, AVIF, GIF images or MP4, WebM videos are allowed.");
    }
    throw new UploadError("Only JPEG, PNG, WebP, AVIF or GIF images are allowed.");
  }

  if (detected.kind === "image" && file.size > maxUploadBytes) {
    throw new UploadError(`Images must be ${Math.round(maxUploadBytes / 1024 / 1024)} MB or smaller.`);
  }

  const d = new Date();
  const key = `media/${folder}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.${detected.ext}`;
  const original = file.name.replace(/[^\w.\- ]+/g, "").slice(0, 120) || detected.kind;
  await s3Client().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: buffer,
      ContentType: detected.type,
      ServerSideEncryption: "AES256",
      CacheControl: "public, max-age=31536000, immutable",
      Metadata: { "original-name": encodeURIComponent(original), "uploaded-by": encodeURIComponent(uploadedBy) },
    }),
  );
  return { key, kind: detected.kind };
}

export async function uploadImage(file: File, folder: MediaFolder, uploadedBy: string): Promise<string> {
  const { key } = await uploadMedia(file, folder, uploadedBy, ["image"]);
  return key;
}

/** Verifies server-side that a referenced S3 media object actually exists and matches the expected kind. */
export async function verifyMediaObject(key: string, expectedKind: MediaKind): Promise<boolean> {
  if (!key.startsWith("media/")) return false;
  if (mediaKindFromKey(key) !== expectedKind) return false;
  try {
    const head = await s3Client().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    const contentType = head.ContentType?.toLowerCase() ?? "";
    return expectedKind === "video" ? contentType.startsWith("video/") : contentType.startsWith("image/");
  } catch (e) {
    if (e instanceof S3ServiceException && (e.$metadata.httpStatusCode === 404 || e.name === "NotFound")) {
      return false;
    }
    throw e;
  }
}

/** Short-lived signed URL for previewing a private object in the admin panel. */
export const signedUrl = (key: string, seconds = 600) =>
  getSignedUrl(s3Client(), new GetObjectCommand({ Bucket: bucket(), Key: key }), { expiresIn: seconds });

/**
 * Admin preview URL for a stored media key. Images go through the Next.js image
 * optimizer at a fixed width (a small AVIF/WebP instead of the multi-MB original);
 * videos stream from the range-capable media route. Both read the same public
 * media route the storefront already uses, so nothing new is exposed.
 */
export type PreviewWidth = 256 | 384 | 640 | 1080;
export function mediaPreviewUrl(key: string, width: PreviewWidth = 384): string {
  const path = `/api/media/${key.replace(/^media\//, "")}`;
  if (mediaKindFromKey(key) === "video" || key.endsWith(".gif")) return path;
  return `/_next/image?url=${encodeURIComponent(path)}&w=${width}&q=70`;
}

export async function listMedia(folder?: MediaFolder, previewWidth: PreviewWidth = 256): Promise<MediaItem[]> {
  const objects: _Object[] = [];
  let ContinuationToken: string | undefined;
  do {
    const res = await s3Client().send(
      new ListObjectsV2Command({ Bucket: bucket(), Prefix: folder ? `media/${folder}/` : "media/", ContinuationToken }),
    );
    objects.push(...(res.Contents ?? []));
    ContinuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (ContinuationToken && objects.length < 5000);

  const sorted = objects
    .filter((o) => o.Key)
    .sort((a, b) => (b.LastModified?.getTime() ?? 0) - (a.LastModified?.getTime() ?? 0));
  return sorted.map((o) => ({
    key: o.Key!,
    folder: o.Key!.split("/")[1] ?? "",
    name: o.Key!.split("/").pop() ?? o.Key!,
    kind: mediaKindFromKey(o.Key!),
    size: o.Size ?? 0,
    uploadedAt: o.LastModified?.toISOString() ?? "",
    url: mediaPreviewUrl(o.Key!, previewWidth),
  }));
}

export async function originalName(key: string) {
  const head = await s3Client().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
  const raw = head.Metadata?.["original-name"];
  return raw ? decodeURIComponent(raw) : key.split("/").pop();
}

/** Map of media key -> places it is referenced (one pass over all data). */
export async function mediaUsageMap(): Promise<Map<string, string[]>> {
  const [products, combos, categories, homepage, reviews] = await Promise.all([
    listProducts(),
    listCombos(),
    listCategories(),
    readDoc("homepage"),
    readDoc("reviews"),
  ]);
  const map = new Map<string, string[]>();
  const add = (key: string | undefined, where: string) => {
    if (!key) return;
    map.set(key, [...(map.get(key) ?? []), where]);
  };
  products.forEach((p) => p.images.forEach((k) => add(k, `Product: ${p.name}`)));
  combos.forEach((c) => c.images.forEach((k) => add(k, `Combo: ${c.name}`)));
  categories.forEach((c) => add(c.imageKey, `Category: ${c.name}`));
  const hp = homepage.data;
  if (hp?.heroSlider) {
    const slider = resolveHeroSliderConfig(hp);
    slider.slides.forEach((slide, i) => {
      add(slide.desktopImageKey, `Homepage Hero Slider: Slide ${i + 1} (desktop)`);
      add(slide.mobileImageKey, `Homepage Hero Slider: Slide ${i + 1} (mobile)`);
    });
  }
  hp?.promoSections.forEach((sec) => add(sec.imageKey, `Homepage: ${sec.title}`));
  reviews.data.forEach((r) => add(r.imageKey, `Review: ${r.customerName}`));
  return map;
}

export const mediaUsage = async (key: string) => (await mediaUsageMap()).get(key) ?? [];

export async function deleteMedia(key: string) {
  if (!key.startsWith("media/")) throw new UploadError("Invalid media key.");
  const uses = await mediaUsage(key);
  if (uses.length) throw new ConflictError(`This file is still in use (${uses.join("; ")}). Remove it there first.`);
  await s3Client().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}
