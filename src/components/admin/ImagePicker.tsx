"use client";

import { ArrowLeft, ArrowRight, Film, ImagePlus, Images, Loader2, Video, X } from "lucide-react";
import { useRef, useState } from "react";

import type { MediaKind } from "@/lib/admin/media-validation";

import { dangerButton, secondaryButton } from "./ui";

export type LibraryImage = { key: string; url: string; name: string; kind?: MediaKind };

type ImagePickerProps = {
  label: string;
  folder: "products" | "combos" | "categories" | "homepage" | "reviews";
  value: string[];
  onChange: (keys: string[]) => void;
  /** Signed preview URLs for already-selected keys. */
  previews: Record<string, string>;
  library: LibraryImage[];
  max?: number;
  mediaKind?: MediaKind;
  confirmRemove?: boolean;
  helpText?: string;
  onPreviewUrl?: (key: string, url: string) => void;
  /** Rejects larger files before uploading (the server enforces its own limit too). */
  maxBytes?: number;
};

const inferKind = (item: Pick<LibraryImage, "key" | "kind">): MediaKind =>
  item.kind ?? (/\.(mp4|webm)$/i.test(item.key) ? "video" : "image");

/** Select images or videos from the media library or upload new ones (server-validated). */
export function ImagePicker({
  label,
  folder,
  value,
  onChange,
  previews: initialPreviews,
  library: initialLibrary,
  max = 8,
  mediaKind = "image",
  confirmRemove = false,
  helpText,
  onPreviewUrl,
  maxBytes,
}: ImagePickerProps) {
  const [previews, setPreviews] = useState(initialPreviews);
  const [library, setLibrary] = useState(initialLibrary);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingRemoveKey, setPendingRemoveKey] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const confirmDialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const isVideo = mediaKind === "video";
  const urlFor = (key: string) => previews[key] ?? library.find((l) => l.key === key)?.url;
  const filteredLibrary = library.filter((item) => inferKind(item) === mediaKind);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    setUploading(true);
    const added: string[] = [];
    // Single-item pickers replace the current item, so they always accept one file.
    const slots = max === 1 ? 1 : max - value.length;
    for (const file of Array.from(files).slice(0, slots)) {
      if (maxBytes && file.size > maxBytes) {
        setError(`${file.name} is ${(file.size / 1048576).toFixed(1)} MB; the limit is ${Math.round(maxBytes / 1048576)} MB. Please compress it and try again.`);
        continue;
      }
      const body = new FormData();
      body.set("file", file);
      body.set("folder", folder);
      body.set("kind", mediaKind);
      try {
        const res = await fetch("/api/admin/media", { method: "POST", body });
        const json = (await res.json()) as { key?: string; url?: string; kind?: MediaKind; error?: string };
        if (!res.ok || !json.key || !json.url) {
          setError(json.error ?? "Upload failed.");
          continue;
        }
        added.push(json.key);
        setPreviews((p) => ({ ...p, [json.key!]: json.url! }));
        setLibrary((l) => [{ key: json.key!, url: json.url!, name: file.name, kind: json.kind ?? mediaKind }, ...l]);
        onPreviewUrl?.(json.key, json.url);
      } catch {
        setError("Network error while uploading.");
      }
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    if (added.length) {
      onChange(max === 1 ? [added[added.length - 1]] : [...value, ...added].slice(0, max));
    }
  };

  const move = (index: number, dir: -1 | 1) => {
    const next = [...value];
    const j = index + dir;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j], next[index]];
    onChange(next);
  };

  const requestRemove = (key: string) => {
    if (!confirmRemove) {
      onChange(value.filter((k) => k !== key));
      return;
    }
    setPendingRemoveKey(key);
    confirmDialogRef.current?.showModal();
  };

  const acceptAttr = isVideo
    ? "video/mp4,video/webm"
    : "image/jpeg,image/png,image/webp,image/avif,image/gif";

  return (
    <fieldset>
      <legend className="mb-1 font-sans text-xs font-semibold uppercase tracking-[0.08em] text-umber">
        {label}{" "}
        <span className="font-normal normal-case tracking-normal">
          ({value.length}/{max}
          {max > 1 ? ", first image is the main one" : ""})
        </span>
      </legend>
      {value.length > 0 && (
        <ul className="mb-3 flex flex-wrap gap-3">
          {value.map((key, i) => {
            const src = urlFor(key);
            return (
              <li key={key} className={isVideo ? "relative w-56" : "relative w-28"}>
                <div
                  className={`${
                    isVideo ? "aspect-video" : "aspect-square"
                  } overflow-hidden rounded-xl border border-gold/40 bg-cream`}
                >
                  {src ? (
                    isVideo ? (
                      <video
                        src={src}
                        controls
                        muted
                        playsInline
                        preload="metadata"
                        className="size-full object-cover"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element -- short-lived signed S3 URL
                      <img src={src} alt={`Selected image ${i + 1}`} className="size-full object-cover" />
                    )
                  ) : (
                    <span className="grid size-full place-items-center p-1 text-center font-sans text-[0.65rem] text-umber">
                      Preview unavailable
                    </span>
                  )}
                </div>
                <div className="mt-1 flex justify-between">
                  {max > 1 ? (
                    <button
                      type="button"
                      onClick={() => move(i, -1)}
                      disabled={i === 0}
                      aria-label={`Move ${mediaKind} ${i + 1} earlier`}
                      className="grid size-8 place-items-center rounded-lg text-umber hover:bg-gold-pale disabled:opacity-30"
                    >
                      <ArrowLeft aria-hidden="true" className="size-4" />
                    </button>
                  ) : (
                    <span className="truncate font-sans text-[0.7rem] text-umber self-center" title={key}>
                      {key.split("/").pop()}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => requestRemove(key)}
                    aria-label={`Remove ${mediaKind} ${i + 1}`}
                    className="grid size-8 shrink-0 place-items-center rounded-lg text-burgundy hover:bg-[#fde8e6]"
                  >
                    <X aria-hidden="true" className="size-4" />
                  </button>
                  {max > 1 && (
                    <button
                      type="button"
                      onClick={() => move(i, 1)}
                      disabled={i === value.length - 1}
                      aria-label={`Move ${mediaKind} ${i + 1} later`}
                      className="grid size-8 place-items-center rounded-lg text-umber hover:bg-gold-pale disabled:opacity-30"
                    >
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <label className={`${secondaryButton} cursor-pointer ${value.length >= max && max > 1 ? "pointer-events-none opacity-50" : ""}`}>
          {uploading ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : isVideo ? (
            <Video aria-hidden="true" className="size-4" />
          ) : (
            <ImagePlus aria-hidden="true" className="size-4" />
          )}
          {uploading ? "Uploading…" : isVideo ? (max === 1 && value.length === 1 ? "Replace video" : "Upload video") : max === 1 && value.length === 1 ? "Replace image" : "Upload images"}
          <input
            ref={fileRef}
            type="file"
            accept={acceptAttr}
            multiple={max > 1}
            disabled={uploading || (value.length >= max && max > 1)}
            onChange={(e) => upload(e.target.files)}
            className="sr-only"
          />
        </label>
        <button
          type="button"
          onClick={() => dialogRef.current?.showModal()}
          disabled={value.length >= max && max > 1}
          className={secondaryButton}
        >
          {isVideo ? <Film aria-hidden="true" className="size-4" /> : <Images aria-hidden="true" className="size-4" />}
          {isVideo ? "Choose video from library" : "Choose from library"}
        </button>
      </div>
      <p className="mt-1 font-sans text-xs text-umber">
        {helpText ??
          (isVideo
            ? "MP4 or WebM · checked on the server."
            : "JPEG, PNG, WebP, AVIF or GIF · checked on the server.")}
      </p>
      {error && (
        <p role="alert" className="mt-1 font-sans text-xs font-semibold text-burgundy">
          {error}
        </p>
      )}

      <dialog
        ref={dialogRef}
        aria-label={isVideo ? "Video media library" : "Media library"}
        className="m-auto w-[min(94vw,820px)] rounded-2xl border border-gold/40 bg-ivory p-0 shadow-card backdrop:bg-ink/50"
      >
        <div className="flex items-center justify-between border-b border-gold/30 px-5 py-3">
          <h2 className="font-display text-[1.4rem] font-bold text-burgundy">
            {isVideo ? "Video library" : "Media library"}
          </h2>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close media library"
            className="grid size-10 place-items-center rounded-full hover:bg-gold-pale"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <div className="max-h-[65dvh] overflow-y-auto p-5">
          {filteredLibrary.length === 0 ? (
            <p className="py-8 text-center font-sans text-sm text-umber">
              {isVideo ? "No videos uploaded yet." : "No images uploaded yet."}
            </p>
          ) : (
            <ul className={isVideo ? "grid grid-cols-1 gap-3 sm:grid-cols-2" : "grid grid-cols-3 gap-3 sm:grid-cols-5"}>
              {filteredLibrary.map((item) => {
                const selected = value.includes(item.key);
                return (
                  <li key={item.key}>
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        if (max === 1) {
                          onChange(selected ? [] : [item.key]);
                          if (!selected) dialogRef.current?.close();
                          return;
                        }
                        onChange(selected ? value.filter((k) => k !== item.key) : [...value, item.key].slice(0, max));
                      }}
                      className={`block w-full overflow-hidden rounded-xl border-2 text-left ${
                        selected ? "border-burgundy" : "border-transparent hover:border-gold/60"
                      }`}
                    >
                      {isVideo ? (
                        <div className="bg-cream">
                          <video
                            src={item.url}
                            muted
                            playsInline
                            preload="metadata"
                            className="aspect-video w-full object-cover"
                          />
                          <p className="truncate px-2 py-1.5 font-sans text-xs font-semibold text-ink">{item.name}</p>
                        </div>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed S3 URL
                        <img src={item.url} alt={item.name} className="aspect-square w-full object-cover" loading="lazy" />
                      )}
                      <span className="sr-only">{selected ? "Selected" : "Not selected"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="border-t border-gold/30 px-5 py-3 text-right">
          <button type="button" onClick={() => dialogRef.current?.close()} className={secondaryButton}>
            Done
          </button>
        </div>
      </dialog>

      <dialog
        ref={confirmDialogRef}
        aria-labelledby="confirm-media-remove"
        className="m-auto w-[min(92vw,420px)] rounded-2xl border border-gold/40 bg-ivory p-0 shadow-card backdrop:bg-ink/50"
      >
        <div className="p-6">
          <h2 id="confirm-media-remove" className="font-display text-[1.4rem] font-bold text-burgundy">
            Remove selected {mediaKind}?
          </h2>
          <p className="mt-2 font-sans text-sm text-ink/85">
            This clears the {mediaKind} from this slot (the file remains in your Media Library). Remember to save to apply on the storefront.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setPendingRemoveKey(null);
                confirmDialogRef.current?.close();
              }}
              className={secondaryButton}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (pendingRemoveKey) onChange(value.filter((k) => k !== pendingRemoveKey));
                setPendingRemoveKey(null);
                confirmDialogRef.current?.close();
              }}
              className={dangerButton}
            >
              Remove
            </button>
          </div>
        </div>
      </dialog>
    </fieldset>
  );
}
