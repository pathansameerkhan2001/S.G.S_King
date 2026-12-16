"use client";

import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Globe,
  GripVertical,
  Monitor,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Smartphone,
  Trash2,
} from "lucide-react";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";

import type { HeroSlide, HeroSliderConfig } from "@/lib/admin/schemas";
import { resolveStorefrontHeroSlides, type ResolvedHeroSlide } from "@/lib/storefront/cms";

import { FieldError, FormMessage, initialActionState, inputClass, labelClass, SubmitButton, Toggle, type ActionState } from "./forms";
import { HeroVideoEditor } from "./HeroVideoEditor";
import { ImagePicker, type LibraryImage } from "./ImagePicker";
import { Badge, Card, dangerButton, secondaryButton } from "./ui";

const makeSlideId = () => `slide-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

function moveItem<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (toIndex < 0 || toIndex >= list.length || fromIndex === toIndex) return list;
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next.map((item, idx) => ({ ...item, displayOrder: idx }));
}

function SliderPreview({
  config,
  viewport,
  includeDrafts,
  resolvePreviewUrl,
}: {
  config: HeroSliderConfig;
  viewport: "desktop" | "mobile";
  includeDrafts: boolean;
  resolvePreviewUrl: (key?: string) => string | undefined;
}) {
  const slides: ResolvedHeroSlide[] = useMemo(() => {
    if (!includeDrafts) {
      return resolveStorefrontHeroSlides(config, resolvePreviewUrl);
    }
    const draftAware: HeroSliderConfig = {
      ...config,
      enabled: true,
      slides: config.slides.map((s) => ({ ...s, enabled: true, published: true })),
    };
    return resolveStorefrontHeroSlides(draftAware, resolvePreviewUrl);
  }, [config, includeDrafts, resolvePreviewUrl]);

  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const safeIndex = slides.length > 0 ? active % slides.length : 0;

  useEffect(() => {
    if (!playing || slides.length <= 1) return;
    const timer = setInterval(() => {
      setActive((i) => (i + 1) % slides.length);
    }, Math.max(3, config.autoplaySeconds) * 1000);
    return () => clearInterval(timer);
  }, [playing, slides.length, config.autoplaySeconds]);

  if (slides.length === 0) {
    return (
      <div className="rounded-xl border border-gold/35 bg-cream/60 px-6 py-10 text-center font-sans text-sm text-umber">
        Hero Slider is disabled and hidden on the homepage.
      </div>
    );
  }

  const isFallbackOnly = slides.length === 1 && slides[0]?.isFallback;
  const isMobile = viewport === "mobile";

  return (
    <div className="space-y-2">
      {!includeDrafts && isFallbackOnly && (
        <p className="rounded-lg border border-gold/40 bg-gold-pale/60 px-3 py-2 font-sans text-xs text-ink">
          No published &amp; enabled slides yet — storefront displays the built-in fallback banner image until you publish a slide.
        </p>
      )}

      <div
        className={
          isMobile
            ? "relative mx-auto aspect-[4/3] w-full max-w-[390px] overflow-hidden rounded-xl border border-gold/40 bg-cream shadow-sm"
            : "relative aspect-[16/9] max-h-[420px] w-full overflow-hidden rounded-xl border border-gold/40 bg-cream shadow-sm"
        }
      >
        {config.transitionStyle === "slide" ? (
          <div
            className="flex h-full transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: `translateX(-${safeIndex * 100}%)` }}
          >
            {slides.map((slide, i) => {
              const src = isMobile ? slide.mobileSrc : slide.desktopSrc;
              return (
                <div key={`${slide.id}-${i}`} className="relative h-full w-full shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element -- admin live preview uses signed S3 URL or built-in asset */}
                  <img src={src} alt={slide.alt} className="size-full object-cover object-center" />
                </div>
              );
            })}
          </div>
        ) : (
          slides.map((slide, i) => {
            const src = isMobile ? slide.mobileSrc : slide.desktopSrc;
            const current = i === safeIndex;
            return (
              <div
                key={`${slide.id}-${i}`}
                className={`absolute inset-0 transition-opacity duration-700 ease-out ${
                  current ? "z-10 opacity-100" : "pointer-events-none z-0 opacity-0"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- admin live preview uses signed S3 URL or built-in asset */}
                <img src={src} alt={slide.alt} className="size-full object-cover object-center" />
              </div>
            );
          })
        )}

        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setActive((safeIndex - 1 + slides.length) % slides.length)}
              aria-label="Preview previous slide"
              className="absolute left-3 top-1/2 z-20 grid size-9 -translate-y-1/2 place-items-center rounded-full border border-gold/60 bg-ivory/90 text-burgundy shadow-sm hover:bg-burgundy hover:text-ivory"
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setActive((safeIndex + 1) % slides.length)}
              aria-label="Preview next slide"
              className="absolute right-3 top-1/2 z-20 grid size-9 -translate-y-1/2 place-items-center rounded-full border border-gold/60 bg-ivory/90 text-burgundy shadow-sm hover:bg-burgundy hover:text-ivory"
            >
              <ChevronRight aria-hidden="true" className="size-4" />
            </button>
            <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-gold/40 bg-ink/40 px-2.5 py-1 backdrop-blur-sm">
              {slides.map((slide, i) => (
                <button
                  key={`${slide.id}-dot-${i}`}
                  type="button"
                  onClick={() => setActive(i)}
                  aria-label={`Preview slide ${i + 1}`}
                  className={`h-2 rounded-full transition-all ${i === safeIndex ? "w-5 bg-gold" : "w-2 bg-ivory/75 hover:bg-ivory"}`}
                />
              ))}
            </div>
          </>
        )}

        <div className="absolute right-3 top-3 z-20 flex items-center gap-1.5">
          {slides.length > 1 && (
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? "Pause preview autoplay" : "Play preview autoplay"}
              className="grid size-8 place-items-center rounded-full border border-gold/50 bg-ivory/90 text-burgundy shadow-sm"
            >
              {playing ? <Pause aria-hidden="true" className="size-3.5" /> : <Play aria-hidden="true" className="size-3.5" />}
            </button>
          )}
          <span className="rounded-full border border-gold/50 bg-ivory/90 px-2.5 py-0.5 font-sans text-[0.7rem] font-semibold text-burgundy">
            {safeIndex + 1} / {slides.length}
          </span>
        </div>
      </div>
    </div>
  );
}

export function HeroForm({
  action,
  initial,
  etag,
  library,
  previews,
  maxVideoBytes,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  initial: HeroSliderConfig;
  etag: string | null;
  library: LibraryImage[];
  previews: Record<string, string>;
  maxVideoBytes: number;
}) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  const [slider, setSlider] = useState<HeroSliderConfig>(initial);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>(() => {
    const seeded: Record<string, string> = { ...previews };
    for (const item of library) {
      if (!seeded[item.key]) seeded[item.key] = item.url;
    }
    return seeded;
  });
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [includeDrafts, setIncludeDrafts] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [pendingDeleteIndex, setPendingDeleteIndex] = useState<number | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  const dirty = JSON.stringify(slider) !== JSON.stringify(initial);
  const publishedLiveCount = slider.slides.filter((s) => s.published && s.enabled).length;
  const errorEntries = Object.entries(state.errors ?? {});

  const resolvePreviewUrl = (key?: string) => (key ? previewUrls[key] : undefined);
  const registerPreviewUrl = (key: string, url: string) => {
    setPreviewUrls((prev) => ({ ...prev, [key]: url }));
  };

  const updateSlide = (index: number, patch: Partial<HeroSlide>) => {
    setSlider((prev) => ({
      ...prev,
      slides: prev.slides.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    }));
  };

  const addSlide = () => {
    if (slider.slides.length >= 12) return;
    setSlider((prev) => ({
      ...prev,
      slides: [
        ...prev.slides,
        {
          id: makeSlideId(),
          desktopImageKey: undefined,
          mobileImageKey: undefined,
          enabled: true,
          published: false,
          displayOrder: prev.slides.length,
        },
      ],
    }));
  };

  const confirmDeleteSlide = (index: number) => {
    setPendingDeleteIndex(index);
    deleteDialogRef.current?.showModal();
  };

  const executeDeleteSlide = () => {
    if (pendingDeleteIndex === null) return;
    setSlider((prev) => ({
      ...prev,
      slides: prev.slides
        .filter((_, i) => i !== pendingDeleteIndex)
        .map((s, i) => ({ ...s, displayOrder: i })),
    }));
    setPendingDeleteIndex(null);
    deleteDialogRef.current?.close();
  };

  const submit = (overrideSlides?: HeroSlide[]) => {
    const nextConfig: HeroSliderConfig = {
      ...slider,
      slides: (overrideSlides ?? slider.slides).map((s, idx) => ({ ...s, displayOrder: idx })),
    };
    const fd = new FormData();
    fd.set("payload", JSON.stringify({ etag, data: nextConfig }));
    startTransition(() => formAction(fd));
  };

  return (
    <div className="max-w-5xl space-y-5">
      <FormMessage state={state} />

      {/* Complete Slider Live Preview */}
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-[1.3rem] font-bold text-burgundy">Complete Slider Preview</h2>
              <Badge tone={publishedLiveCount > 0 ? "good" : "warn"}>
                {publishedLiveCount} live · {slider.slides.length} total
              </Badge>
              {dirty && <Badge tone="warn">Unsaved changes</Badge>}
            </div>
            <p className="font-sans text-xs text-umber">
              Image slides (shown when the hero video is off or unavailable). Preview published output or all slides including drafts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-gold/40 bg-ivory p-0.5">
              <button
                type="button"
                onClick={() => setIncludeDrafts(false)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-sans text-xs font-semibold ${
                  !includeDrafts ? "bg-burgundy text-ivory" : "text-umber hover:text-burgundy"
                }`}
              >
                <Globe aria-hidden="true" className="size-3.5" />
                Live only
              </button>
              <button
                type="button"
                onClick={() => setIncludeDrafts(true)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-sans text-xs font-semibold ${
                  includeDrafts ? "bg-burgundy text-ivory" : "text-umber hover:text-burgundy"
                }`}
              >
                <Eye aria-hidden="true" className="size-3.5" />
                Incl. drafts
              </button>
            </div>
            <div className="inline-flex rounded-xl border border-gold/40 bg-ivory p-0.5">
              <button
                type="button"
                onClick={() => setViewport("desktop")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-sans text-xs font-semibold ${
                  viewport === "desktop" ? "bg-burgundy text-ivory" : "text-umber hover:text-burgundy"
                }`}
              >
                <Monitor aria-hidden="true" className="size-3.5" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setViewport("mobile")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-sans text-xs font-semibold ${
                  viewport === "mobile" ? "bg-burgundy text-ivory" : "text-umber hover:text-burgundy"
                }`}
              >
                <Smartphone aria-hidden="true" className="size-3.5" />
                Mobile
              </button>
            </div>
          </div>
        </div>

        <SliderPreview
          config={slider}
          viewport={viewport}
          includeDrafts={includeDrafts}
          resolvePreviewUrl={resolvePreviewUrl}
        />
      </Card>

      <form
        noValidate
        aria-busy={pending || undefined}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="space-y-5"
      >
        <HeroVideoEditor
          value={slider.video}
          onChange={(video) => setSlider((prev) => ({ ...prev, video }))}
          library={library}
          previews={previewUrls}
          onPreviewUrl={registerPreviewUrl}
          state={state}
          maxVideoBytes={maxVideoBytes}
          fallbackPoster={resolveStorefrontHeroSlides({ ...slider, enabled: true }, resolvePreviewUrl)[0]?.desktopSrc ?? ""}
          sliderEnabled={slider.enabled}
        />

        {/* Slider Behavior Settings */}
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-[220px]">
              <h2 className="font-display text-[1.25rem] font-bold text-burgundy">Slider Behavior</h2>
              <p className="font-sans text-xs text-umber">Configure autoplay interval and transition style. Default interval is 5 seconds.</p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <label htmlFor="autoplaySeconds" className={labelClass}>
                  Autoplay (sec)
                </label>
                <input
                  id="autoplaySeconds"
                  type="number"
                  min={3}
                  max={15}
                  value={slider.autoplaySeconds}
                  onChange={(e) =>
                    setSlider((prev) => ({
                      ...prev,
                      autoplaySeconds: Math.min(15, Math.max(3, Number(e.target.value) || 5)),
                    }))
                  }
                  className={`${inputClass} w-28`}
                />
              </div>
              <div>
                <label htmlFor="transitionStyle" className={labelClass}>
                  Transition
                </label>
                <select
                  id="transitionStyle"
                  value={slider.transitionStyle}
                  onChange={(e) =>
                    setSlider((prev) => ({
                      ...prev,
                      transitionStyle: e.target.value === "slide" ? "slide" : "fade",
                    }))
                  }
                  className={`${inputClass} w-44`}
                >
                  <option value="fade">Smooth fade</option>
                  <option value="slide">Horizontal slide</option>
                </select>
              </div>
              <div className="pt-4">
                <Toggle
                  label="Hero section active"
                  checked={slider.enabled}
                  onChange={(v) => setSlider((prev) => ({ ...prev, enabled: v }))}
                />
              </div>
            </div>
          </div>
        </Card>

        {/* Slides List */}
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[1.35rem] font-bold text-burgundy">Hero Slides ({slider.slides.length}/12)</h2>
              <p className="font-sans text-xs text-umber">
                Drag cards or use arrows to reorder. Only <strong>Published &amp; Enabled</strong> slides appear on the homepage.
              </p>
            </div>
            <button
              type="button"
              onClick={addSlide}
              disabled={slider.slides.length >= 12}
              className={secondaryButton}
            >
              <Plus aria-hidden="true" className="size-4" />
              Add slide
            </button>
          </div>

          {slider.slides.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gold/50 bg-cream/40 px-6 py-10 text-center">
              <p className="font-display text-lg font-semibold text-burgundy">No custom hero slides yet</p>
              <p className="mt-1 font-sans text-sm text-umber">
                Click &ldquo;Add slide&rdquo; to upload desktop and mobile banner images. Until a slide is published, the storefront uses the built-in hero photo.
              </p>
              <button type="button" onClick={addSlide} className={`${secondaryButton} mt-4`}>
                <Plus aria-hidden="true" className="size-4" />
                Add first slide
              </button>
            </div>
          ) : (
            <ol className="space-y-4">
              {slider.slides.map((slide, index) => {
                const deskSrc = resolvePreviewUrl(slide.desktopImageKey);
                const mobSrc = resolvePreviewUrl(slide.mobileImageKey) ?? deskSrc;
                const live = slide.published && slide.enabled;

                return (
                  <li
                    key={slide.id}
                    draggable
                    onDragStart={() => setDragIndex(index)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIndex !== null && dragIndex !== index) {
                        setSlider((prev) => ({ ...prev, slides: moveItem(prev.slides, dragIndex, index) }));
                      }
                      setDragIndex(null);
                    }}
                    onDragEnd={() => setDragIndex(null)}
                    className={`rounded-2xl border bg-ivory p-4 transition-colors ${
                      dragIndex === index ? "border-burgundy bg-gold-pale/40" : "border-gold/35"
                    }`}
                  >
                    {/* Slide toolbar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gold/25 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          aria-hidden="true"
                          title="Drag to reorder"
                          className="grid size-8 cursor-grab place-items-center rounded-lg text-umber hover:bg-gold-pale"
                        >
                          <GripVertical className="size-4" />
                        </span>
                        <span className="font-display text-lg font-bold text-burgundy">Slide #{index + 1}</span>
                        {live ? (
                          <Badge tone="good">Published · Live</Badge>
                        ) : slide.published && !slide.enabled ? (
                          <Badge tone="warn">Published · Disabled</Badge>
                        ) : (
                          <Badge>Unpublished Draft</Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSlider((prev) => ({ ...prev, slides: moveItem(prev.slides, index, index - 1) }))
                          }
                          disabled={index === 0}
                          aria-label={`Move slide ${index + 1} up`}
                          className="grid size-9 place-items-center rounded-lg border border-gold/35 text-umber hover:bg-gold-pale disabled:opacity-30"
                        >
                          <ArrowUp aria-hidden="true" className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSlider((prev) => ({ ...prev, slides: moveItem(prev.slides, index, index + 1) }))
                          }
                          disabled={index === slider.slides.length - 1}
                          aria-label={`Move slide ${index + 1} down`}
                          className="grid size-9 place-items-center rounded-lg border border-gold/35 text-umber hover:bg-gold-pale disabled:opacity-30"
                        >
                          <ArrowDown aria-hidden="true" className="size-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => updateSlide(index, { published: !slide.published })}
                          className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 font-sans text-xs font-semibold transition-colors ${
                            slide.published
                              ? "border-burgundy/40 bg-ivory text-burgundy hover:bg-gold-pale"
                              : "border-[#2f7a3d]/40 bg-[#e6f4ea] text-[#2f7a3d] hover:bg-[#d5ebd9]"
                          }`}
                        >
                          {slide.published ? <EyeOff aria-hidden="true" className="size-3.5" /> : <Globe aria-hidden="true" className="size-3.5" />}
                          {slide.published ? "Unpublish" : "Publish"}
                        </button>

                        <Toggle
                          label="Enabled"
                          checked={slide.enabled}
                          onChange={(v) => updateSlide(index, { enabled: v })}
                        />

                        <button
                          type="button"
                          onClick={() => confirmDeleteSlide(index)}
                          aria-label={`Delete slide ${index + 1}`}
                          className="grid size-9 place-items-center rounded-xl text-burgundy hover:bg-[#fde8e6]"
                        >
                          <Trash2 aria-hidden="true" className="size-4" />
                        </button>
                      </div>
                    </div>

                    {/* Desktop + Mobile image pickers */}
                    <div className="mt-4 grid gap-5 lg:grid-cols-2">
                      <div className="rounded-xl border border-gold/25 bg-cream/35 p-3.5">
                        <ImagePicker
                          label={`Slide ${index + 1} desktop image *`}
                          folder="homepage"
                          mediaKind="image"
                          max={1}
                          confirmRemove
                          value={slide.desktopImageKey ? [slide.desktopImageKey] : []}
                          onChange={(keys) => updateSlide(index, { desktopImageKey: keys[0] })}
                          onPreviewUrl={registerPreviewUrl}
                          previews={previewUrls}
                          library={library}
                          helpText="Recommended: 1920 × 860+ px widescreen landscape (JPEG, PNG, WebP, AVIF)."
                        />
                        <FieldError state={state} name={`slides.${index}.desktopImageKey`} />
                      </div>

                      <div className="rounded-xl border border-gold/25 bg-cream/35 p-3.5">
                        <ImagePicker
                          label={`Slide ${index + 1} mobile image (optional)`}
                          folder="homepage"
                          mediaKind="image"
                          max={1}
                          confirmRemove
                          value={slide.mobileImageKey ? [slide.mobileImageKey] : []}
                          onChange={(keys) => updateSlide(index, { mobileImageKey: keys[0] })}
                          onPreviewUrl={registerPreviewUrl}
                          previews={previewUrls}
                          library={library}
                          helpText="Optional: 800 × 600+ px (4:3). Falls back to desktop image on mobile if omitted."
                        />
                        <FieldError state={state} name={`slides.${index}.mobileImageKey`} />
                      </div>
                    </div>

                    {/* Side-by-side slide thumbnails */}
                    <div className="mt-3 grid gap-3 sm:grid-cols-[1.6fr_1fr]">
                      <div className="rounded-xl border border-gold/20 bg-cream/25 p-2.5">
                        <p className="mb-1.5 flex items-center gap-1.5 font-sans text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-umber">
                          <Monitor aria-hidden="true" className="size-3.5" />
                          Desktop preview
                        </p>
                        <div className="aspect-[16/9] overflow-hidden rounded-lg border border-gold/30 bg-ivory">
                          {deskSrc ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={deskSrc} alt={`Slide ${index + 1} desktop`} className="size-full object-cover object-center" />
                          ) : (
                            <span className="grid size-full place-items-center font-sans text-xs text-umber">
                              Select a desktop image above
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="rounded-xl border border-gold/20 bg-cream/25 p-2.5">
                        <p className="mb-1.5 flex items-center gap-1.5 font-sans text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-umber">
                          <Smartphone aria-hidden="true" className="size-3.5" />
                          Mobile preview {!slide.mobileImageKey && deskSrc ? "(uses desktop)" : ""}
                        </p>
                        <div className="mx-auto aspect-[4/3] max-w-[220px] overflow-hidden rounded-lg border border-gold/30 bg-ivory">
                          {mobSrc ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={mobSrc} alt={`Slide ${index + 1} mobile`} className="size-full object-cover object-center" />
                          ) : (
                            <span className="grid size-full place-items-center font-sans text-xs text-umber">
                              No image selected
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>

        {errorEntries.length > 0 && (
          <div role="alert" className="rounded-xl bg-[#fde8e6] p-3 font-sans text-xs text-burgundy">
            <p className="font-semibold">Please fix {errorEntries.length} validation issue(s):</p>
            <ul className="mt-1 list-disc pl-4">
              {errorEntries.map(([field, msg]) => (
                <li key={field}>
                  {field}: {msg}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <SubmitButton pending={pending}>Save &amp; apply hero</SubmitButton>
          {dirty && (
            <button type="button" onClick={() => setSlider(initial)} className={secondaryButton}>
              <RotateCcw aria-hidden="true" className="size-4" />
              Discard unsaved changes
            </button>
          )}
        </div>
      </form>

      <dialog
        ref={deleteDialogRef}
        aria-labelledby="confirm-slide-delete"
        className="m-auto w-[min(92vw,420px)] rounded-2xl border border-gold/40 bg-ivory p-0 shadow-card backdrop:bg-ink/50"
      >
        <div className="p-6">
          <h2 id="confirm-slide-delete" className="font-display text-[1.4rem] font-bold text-burgundy">
            Delete Slide #{pendingDeleteIndex !== null ? pendingDeleteIndex + 1 : ""}?
          </h2>
          <p className="mt-2 font-sans text-sm text-ink/85">
            This removes the slide from the slider list (uploaded S3 images remain in your Media Library). Save changes afterwards to apply on the storefront.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setPendingDeleteIndex(null);
                deleteDialogRef.current?.close();
              }}
              className={secondaryButton}
            >
              Cancel
            </button>
            <button type="button" onClick={executeDeleteSlide} className={dangerButton}>
              Delete slide
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
