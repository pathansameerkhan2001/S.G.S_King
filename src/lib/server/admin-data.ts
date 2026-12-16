import "server-only";

import type { LibraryImage } from "@/components/admin/ImagePicker";

import { listMedia, mediaPreviewUrl, type MediaFolder, type PreviewWidth } from "./repo/media";

/** Media library items for pickers (optimized preview URLs, see mediaPreviewUrl). */
export async function mediaLibrary(folder?: MediaFolder, previewWidth: PreviewWidth = 384): Promise<LibraryImage[]> {
  return (await listMedia(folder, previewWidth)).map((m) => ({ key: m.key, url: m.url, name: m.name, kind: m.kind }));
}

/** Optimized preview URLs for already-selected keys (no S3 round trips). */
export async function previewsFor(keys: (string | undefined)[], width: PreviewWidth = 384): Promise<Record<string, string>> {
  const unique = [...new Set(keys.filter((k): k is string => !!k))];
  return Object.fromEntries(unique.map((k) => [k, mediaPreviewUrl(k, width)] as const));
}

/** Reads a JSON "payload" field posted by admin forms. */
export function readPayload<T = unknown>(formData: FormData): T | null {
  try {
    const raw = formData.get("payload");
    return typeof raw === "string" && raw.length < 200_000 ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
