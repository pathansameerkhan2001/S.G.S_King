"use client";

import { Film, Link2, Monitor, Smartphone, Trash2, Upload } from "lucide-react";
import { useState } from "react";

import type { HeroVideoConfig } from "@/lib/admin/schemas";
import { DEFAULT_HERO_VIDEO_CONFIG } from "@/lib/storefront/cms";

import { FieldError, inputClass, labelClass, Toggle, type ActionState } from "./forms";
import { ImagePicker, type LibraryImage } from "./ImagePicker";
import { Badge, Card, secondaryButton } from "./ui";

type Props = {
  value: HeroVideoConfig | undefined;
  onChange: (next: HeroVideoConfig) => void;
  library: LibraryImage[];
  previews: Record<string, string>;
  onPreviewUrl: (key: string, url: string) => void;
  state: ActionState;
  /** Server upload limit for videos, in bytes. */
  maxVideoBytes: number;
  /** Poster used when no poster image is chosen (first live slide or the built-in photo). */
  fallbackPoster: string;
  sliderEnabled: boolean;
};

const isHttpsMediaUrl = (v?: string) => {
  if (!v) return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && /\.(mp4|webm)$/i.test(u.pathname);
  } catch {
    return false;
  }
};

/** Admin card: upload or link a hero video, choose posters and overlay text, and preview before saving. */
export function HeroVideoEditor({ value, onChange, library, previews, onPreviewUrl, state, maxVideoBytes, fallbackPoster, sliderEnabled }: Props) {
  const v = value ?? DEFAULT_HERO_VIDEO_CONFIG;
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const set = (patch: Partial<HeroVideoConfig>) => onChange({ ...v, ...patch });
  const url = (key?: string) => (key ? previews[key] : undefined);

  const desktopSrc = v.source === "url" ? (isHttpsMediaUrl(v.desktopVideoUrl) ? v.desktopVideoUrl : undefined) : url(v.desktopVideoKey);
  const mobileSrc = (v.source === "url" ? (isHttpsMediaUrl(v.mobileVideoUrl) ? v.mobileVideoUrl : undefined) : url(v.mobileVideoKey)) ?? desktopSrc;
  const desktopPoster = url(v.posterKey) ?? fallbackPoster;
  const mobilePoster = url(v.mobilePosterKey) ?? desktopPoster;
  const previewSrc = viewport === "desktop" ? desktopSrc : mobileSrc;
  const previewPoster = viewport === "desktop" ? desktopPoster : mobilePoster;
  const live = sliderEnabled && v.enabled && !!desktopSrc;
  const limitMb = Math.round(maxVideoBytes / 1048576);

  const removeVideo = () =>
    set({ enabled: false, desktopVideoKey: undefined, mobileVideoKey: undefined, desktopVideoUrl: undefined, mobileVideoUrl: undefined });

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex items-center gap-2 font-display text-[1.35rem] font-bold text-burgundy">
              <Film aria-hidden="true" className="size-5 text-gold-deep" />
              Hero Video
            </h2>
            {live ? <Badge tone="good">Live: replaces the image slider</Badge> : v.enabled ? <Badge tone="warn">Enabled · needs a video</Badge> : <Badge>Off: image slider shown</Badge>}
          </div>
          <p className="mt-0.5 max-w-2xl font-sans text-xs text-umber">
            When enabled, the homepage shows this video (muted, looping) instead of the slider. The poster shows while the video loads, if it
            can&rsquo;t play, and for visitors with reduced-motion or data-saver settings. The image slider stays as the fallback.
          </p>
        </div>
        <Toggle label="Show video on homepage" checked={v.enabled} onChange={(enabled) => set({ enabled })} />
      </div>

      {/* Preview */}
      <div className="mt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="font-sans text-xs font-semibold uppercase tracking-[0.12em] text-umber">Preview (before publishing)</p>
          <div className="inline-flex rounded-xl border border-gold/40 bg-ivory p-0.5">
            {(["desktop", "mobile"] as const).map((vp) => (
              <button
                key={vp}
                type="button"
                onClick={() => setViewport(vp)}
                aria-pressed={viewport === vp}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-sans text-xs font-semibold capitalize ${viewport === vp ? "bg-burgundy text-ivory" : "text-umber hover:text-burgundy"}`}
              >
                {vp === "desktop" ? <Monitor aria-hidden="true" className="size-3.5" /> : <Smartphone aria-hidden="true" className="size-3.5" />}
                {vp}
              </button>
            ))}
          </div>
        </div>
        <div
          className={`relative overflow-hidden rounded-xl border border-gold/40 bg-cream ${viewport === "mobile" ? "mx-auto aspect-[4/3] max-w-[390px]" : "aspect-[16/9] max-h-[420px] w-full"}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of a signed S3 URL or built-in asset */}
          <img src={previewPoster} alt="" className="absolute inset-0 size-full object-cover" />
          {previewSrc && (
            <video key={previewSrc} src={previewSrc} poster={previewPoster} muted loop playsInline autoPlay controls className="absolute inset-0 size-full object-cover" />
          )}
          {(v.heading || v.subtitle || v.ctaLabel) && (
            <div className="pointer-events-none absolute inset-0 flex items-end bg-gradient-to-t from-ink/70 via-ink/25 to-transparent p-4 sm:items-center sm:bg-gradient-to-r sm:p-8">
              <div className="max-w-md text-ivory">
                {v.heading && <p className={`font-display font-bold leading-tight ${viewport === "mobile" ? "text-xl" : "text-3xl"}`}>{v.heading}</p>}
                {v.subtitle && <p className="mt-1 font-display text-sm italic text-ivory/90">{v.subtitle}</p>}
                {v.ctaLabel && <span className="mt-3 inline-flex h-9 items-center rounded-lg bg-burgundy px-4 font-display text-sm font-semibold">{v.ctaLabel}</span>}
              </div>
            </div>
          )}
          {!previewSrc && (
            <p className="absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-ivory/90 px-3 py-1 font-sans text-xs text-umber">
              No video selected: poster shown
            </p>
          )}
        </div>
      </div>

      {/* Source */}
      <fieldset className="mt-5">
        <legend className={labelClass}>Video source</legend>
        <div className="mt-1 inline-flex rounded-xl border border-gold/40 bg-ivory p-0.5">
          {(
            [
              ["upload", "Upload to media library", Upload],
              ["url", "Video URL", Link2],
            ] as const
          ).map(([id, text, Icon]) => (
            <label
              key={id}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 font-sans text-xs font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-gold ${v.source === id ? "bg-burgundy text-ivory" : "text-umber hover:text-burgundy"}`}
            >
              <input type="radio" name="heroVideoSource" value={id} checked={v.source === id} onChange={() => set({ source: id })} className="sr-only" />
              <Icon aria-hidden="true" className="size-3.5" />
              {text}
            </label>
          ))}
        </div>
      </fieldset>

      {v.source === "upload" ? (
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          <div className="rounded-xl border border-gold/25 bg-cream/35 p-3.5">
            <ImagePicker
              label="Hero video (desktop) *"
              folder="homepage"
              mediaKind="video"
              max={1}
              confirmRemove
              maxBytes={maxVideoBytes}
              value={v.desktopVideoKey ? [v.desktopVideoKey] : []}
              onChange={(keys) => set({ desktopVideoKey: keys[0] })}
              onPreviewUrl={onPreviewUrl}
              previews={previews}
              library={library}
              helpText={`MP4 (H.264) or WebM, up to ${limitMb} MB. Recommended: 1920×1080, 10–20 seconds, no audio, under 8 MB.`}
            />
            <FieldError state={state} name="video.desktopVideoKey" />
          </div>
          <div className="rounded-xl border border-gold/25 bg-cream/35 p-3.5">
            <ImagePicker
              label="Mobile video (optional)"
              folder="homepage"
              mediaKind="video"
              max={1}
              confirmRemove
              maxBytes={maxVideoBytes}
              value={v.mobileVideoKey ? [v.mobileVideoKey] : []}
              onChange={(keys) => set({ mobileVideoKey: keys[0] })}
              onPreviewUrl={onPreviewUrl}
              previews={previews}
              library={library}
              helpText="Optional smaller file for phones (e.g. 1080×810, under 4 MB). Uses the desktop video if empty."
            />
            <FieldError state={state} name="video.mobileVideoKey" />
          </div>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <label htmlFor="heroVideoUrl" className={labelClass}>Video URL (desktop) *</label>
            <input
              id="heroVideoUrl"
              type="url"
              inputMode="url"
              placeholder="https://cdn.example.com/hero.mp4"
              value={v.desktopVideoUrl ?? ""}
              onChange={(e) => set({ desktopVideoUrl: e.target.value })}
              className={inputClass}
            />
            <FieldError state={state} name="video.desktopVideoUrl" />
          </div>
          <div>
            <label htmlFor="heroMobileVideoUrl" className={labelClass}>Mobile video URL (optional)</label>
            <input
              id="heroMobileVideoUrl"
              type="url"
              inputMode="url"
              placeholder="https://cdn.example.com/hero-mobile.mp4"
              value={v.mobileVideoUrl ?? ""}
              onChange={(e) => set({ mobileVideoUrl: e.target.value })}
              className={inputClass}
            />
            <FieldError state={state} name="video.mobileVideoUrl" />
          </div>
          <p className="font-sans text-xs text-umber lg:col-span-2">
            Must be a direct https:// link to an .mp4 or .webm file. YouTube and Vimeo page links can&rsquo;t be used as a background video.
            Uploading is recommended: uploaded videos are served from your own storage.
          </p>
        </div>
      )}

      {/* Posters */}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-gold/25 bg-cream/35 p-3.5">
          <ImagePicker
            label="Poster / thumbnail image"
            folder="homepage"
            mediaKind="image"
            max={1}
            confirmRemove
            value={v.posterKey ? [v.posterKey] : []}
            onChange={(keys) => set({ posterKey: keys[0] })}
            onPreviewUrl={onPreviewUrl}
            previews={previews}
            library={library}
            helpText="Shown before the video plays and if it can't load. Defaults to the first live slide image or the built-in hero photo."
          />
          <FieldError state={state} name="video.posterKey" />
        </div>
        <div className="rounded-xl border border-gold/25 bg-cream/35 p-3.5">
          <ImagePicker
            label="Mobile poster (optional)"
            folder="homepage"
            mediaKind="image"
            max={1}
            confirmRemove
            value={v.mobilePosterKey ? [v.mobilePosterKey] : []}
            onChange={(keys) => set({ mobilePosterKey: keys[0] })}
            onPreviewUrl={onPreviewUrl}
            previews={previews}
            library={library}
            helpText="4:3 image for phones. Uses the poster above if empty."
          />
          <FieldError state={state} name="video.mobilePosterKey" />
        </div>
      </div>

      {/* Text */}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="heroVideoHeading" className={labelClass}>Heading</label>
          <input id="heroVideoHeading" maxLength={120} value={v.heading} onChange={(e) => set({ heading: e.target.value })} placeholder="e.g. Taste the Tradition of Rayalaseema" className={inputClass} />
          <FieldError state={state} name="video.heading" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="heroVideoSubtitle" className={labelClass}>Subtitle</label>
          <input id="heroVideoSubtitle" maxLength={300} value={v.subtitle} onChange={(e) => set({ subtitle: e.target.value })} placeholder="e.g. Handmade laddus, sweets and millet powders from Kadapa" className={inputClass} />
          <FieldError state={state} name="video.subtitle" />
        </div>
        <div>
          <label htmlFor="heroVideoCtaLabel" className={labelClass}>Button text</label>
          <input id="heroVideoCtaLabel" maxLength={50} value={v.ctaLabel ?? ""} onChange={(e) => set({ ctaLabel: e.target.value })} placeholder="Shop Now" className={inputClass} />
          <FieldError state={state} name="video.ctaLabel" />
        </div>
        <div>
          <label htmlFor="heroVideoCtaHref" className={labelClass}>Button link</label>
          <input id="heroVideoCtaHref" maxLength={240} value={v.ctaHref ?? ""} onChange={(e) => set({ ctaHref: e.target.value })} placeholder="/shop" className={inputClass} />
          <FieldError state={state} name="video.ctaHref" />
        </div>
        <p className="font-sans text-xs text-umber sm:col-span-2">Leave all text empty for a video-only hero.</p>
      </div>

      {(v.desktopVideoKey || v.mobileVideoKey || v.desktopVideoUrl || v.mobileVideoUrl) && (
        <div className="mt-5 border-t border-gold/25 pt-4">
          <button type="button" onClick={removeVideo} className={secondaryButton}>
            <Trash2 aria-hidden="true" className="size-4" />
            Remove video &amp; switch back to image slider
          </button>
          <p className="mt-1 font-sans text-xs text-umber">Files stay in the Media Library. Save to apply.</p>
        </div>
      )}
    </Card>
  );
}
