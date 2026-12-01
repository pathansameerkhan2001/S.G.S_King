"use client";

import { ArrowRight, Monitor, RotateCcw, Smartphone } from "lucide-react";
import { startTransition, useActionState, useEffect, useState } from "react";

import { CurvedUnderline, HeritageLandscape, LeafSprig, Mandala } from "@/components/decor/Ornaments";
import { LocationBadge } from "@/components/home/hero/LocationBadge";
import type { HeroConfig } from "@/lib/admin/schemas";
import {
  DEFAULT_HERO_CONFIG,
  heroFocalPointClass,
  heroOverlayClass,
  resolveHeroMedia,
} from "@/lib/storefront/cms";

import { FieldError, FormMessage, initialActionState, inputClass, labelClass, SubmitButton, Toggle, type ActionState } from "./forms";
import { ImagePicker, type LibraryImage } from "./ImagePicker";
import { Badge, Card, secondaryButton } from "./ui";

function HeroPreview({
  config,
  viewport,
  resolvePreviewUrl,
}: {
  config: HeroConfig;
  viewport: "desktop" | "mobile";
  resolvePreviewUrl: (key?: string) => string | undefined;
}) {
  if (!config.enabled) {
    return (
      <div className="rounded-xl border border-gold/30 bg-ivory px-6 py-10 text-center font-sans text-sm text-umber">
        Hero section is currently disabled and will not be shown on the storefront homepage.
      </div>
    );
  }

  const { desktop, mobile } = resolveHeroMedia(config, resolvePreviewUrl);
  const slot = viewport === "mobile" ? mobile : desktop;
  const centered = config.contentAlignment === "center";
  const mediaLeft = config.textPlacement === "media-left";
  const isDesktop = viewport === "desktop";
  const overlayClass = heroOverlayClass(config.overlayStrength);
  const focalClass = heroFocalPointClass(config.focalPoint, isDesktop);
  const hasLine2 = config.headingLine2.trim().length > 0;
  const hasSecondary = Boolean(config.secondaryCtaLabel?.trim() && config.secondaryCtaHref?.trim());

  return (
    <div
      className={
        isDesktop
          ? "hero-backdrop relative isolate overflow-hidden rounded-xl border border-gold/35 shadow-sm min-h-[380px]"
          : "hero-backdrop relative isolate mx-auto max-w-[390px] overflow-hidden rounded-xl border border-gold/35 shadow-sm"
      }
    >
      <Mandala className="pointer-events-none absolute -left-[75px] -top-[50px] -z-10 size-[190px] text-gold opacity-25" />
      {isDesktop && (
        <HeritageLandscape
          className={`pointer-events-none absolute bottom-0 -z-10 h-auto w-[52%] text-sepia opacity-75 ${
            mediaLeft ? "right-0 -scale-x-100" : "left-0"
          }`}
        />
      )}

      <div className={isDesktop ? "relative px-8 pb-16 pt-8" : "relative px-5 pt-6"}>
        <div
          className={[
            "relative z-10",
            isDesktop ? "w-[54%]" : "w-full",
            isDesktop && mediaLeft ? "ml-auto" : "",
            centered ? "text-center" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {config.eyebrow.trim().length > 0 && (
            <p
              className={`inline-flex items-center gap-2 rounded-full border border-gold/80 bg-gold-pale/85 px-3.5 py-1 font-display text-sm font-semibold text-ink ${
                centered ? "mx-auto" : ""
              }`}
            >
              <LeafSprig className="h-3 w-4 text-gold-deep" />
              {config.eyebrow}
              <LeafSprig className="h-3 w-4 text-gold-deep" />
            </p>
          )}

          <h3 className="mt-4 font-display text-[2rem] font-bold leading-[1.02] tracking-[-0.012em] text-burgundy">
            {hasLine2 ? (
              <>
                <span className="block">{config.headingLine1 || "Hero Title"}</span>
                <span className="relative inline-block pb-[0.18em]">
                  {config.headingLine2}
                  <CurvedUnderline className="absolute bottom-[-0.04em] left-[34%] h-[0.26em] w-[70%] text-gold" />
                </span>
              </>
            ) : (
              <span className="relative inline-block pb-[0.18em]">
                {config.headingLine1 || "Hero Title"}
                <CurvedUnderline className="absolute bottom-[-0.04em] left-[34%] h-[0.26em] w-[70%] text-gold" />
              </span>
            )}
          </h3>

          {config.description.trim().length > 0 && (
            <p className={`mt-3 max-w-md font-display text-base leading-snug text-ink/90 ${centered ? "mx-auto" : ""}`}>
              {config.description}
            </p>
          )}

          <div className={`mt-5 flex flex-wrap gap-2.5 ${centered ? "justify-center" : ""}`}>
            <span className="inline-flex h-10 items-center gap-2 rounded-xl bg-burgundy px-5 font-display text-sm font-semibold text-ivory shadow-soft">
              {config.primaryCtaLabel || "Explore"}
              <ArrowRight aria-hidden="true" className="size-4" />
            </span>
            {hasSecondary && (
              <span className="inline-flex h-10 items-center rounded-xl border border-burgundy/35 bg-ivory/90 px-4 font-display text-sm font-semibold text-burgundy">
                {config.secondaryCtaLabel}
              </span>
            )}
          </div>

          {!isDesktop && (
            <div className="relative mt-4 h-16">
              <HeritageLandscape className="absolute -left-3 bottom-0 h-full w-[calc(100%+1.5rem)] text-sepia opacity-55" />
              <LocationBadge className={`absolute bottom-1 scale-90 ${centered ? "left-1/2 -translate-x-1/2" : "left-0 origin-left"}`} />
            </div>
          )}
        </div>
      </div>

      <div
        className={
          isDesktop
            ? `absolute inset-y-0 w-[54%] ${
                mediaLeft
                  ? "left-0 [mask-image:linear-gradient(to_left,transparent_0%,rgb(0_0_0/0.55)_12%,#000_26%)]"
                  : "right-0 [mask-image:linear-gradient(to_right,transparent_0%,rgb(0_0_0/0.55)_12%,#000_26%)]"
              }`
            : "relative -mt-4 aspect-[5/4] w-full [mask-image:linear-gradient(to_bottom,transparent_0%,#000_20%)]"
        }
      >
        {slot.type === "video" ? (
          <video
            key={slot.src}
            src={slot.src}
            poster={slot.posterSrc}
            autoPlay
            muted
            loop
            playsInline
            className={`size-full object-cover ${focalClass}`}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- preview handles both static fallback and signed S3 URLs
          <img src={slot.src} alt={slot.alt} className={`size-full object-cover ${focalClass}`} />
        )}
        {overlayClass && <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${overlayClass}`} />}
      </div>

      {isDesktop && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-8 pb-5">
          <div className={`flex ${mediaLeft ? "justify-end" : "justify-start"}`}>
            <LocationBadge className="scale-90 origin-bottom-left" />
          </div>
        </div>
      )}
    </div>
  );
}

export function HeroForm({
  action,
  initial,
  etag,
  library,
  previews: initialPreviews,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  initial: HeroConfig;
  etag: string | null;
  library: LibraryImage[];
  previews: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  const [hero, setHero] = useState<HeroConfig>(initial);
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");
  const [previews, setPreviews] = useState<Record<string, string>>(initialPreviews);

  const isDirty = JSON.stringify(hero) !== JSON.stringify(initial);

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  const registerPreviewUrl = (key: string, url: string) => {
    setPreviews((p) => ({ ...p, [key]: url }));
  };

  const resolvePreviewUrl = (key?: string) => {
    if (!key) return undefined;
    return previews[key] ?? library.find((item) => item.key === key)?.url;
  };

  const set = <K extends keyof HeroConfig>(field: K, value: HeroConfig[K]) => {
    setHero((h) => ({ ...h, [field]: value }));
  };

  return (
    <form
      noValidate
      aria-busy={pending || undefined}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData();
        fd.set("payload", JSON.stringify({ etag, data: hero }));
        startTransition(() => formAction(fd));
      }}
      className="max-w-5xl space-y-5"
    >
      <FormMessage state={state} />

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[1.3rem] font-bold text-burgundy">Live preview</h2>
            <p className="font-sans text-xs text-umber">
              Preview desktop and mobile layouts (including custom mobile media or desktop fallback) before saving.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isDirty && <Badge tone="warn">Unsaved changes</Badge>}
            <div className="inline-flex rounded-xl border border-gold/45 bg-cream/60 p-1" role="group" aria-label="Preview device">
              <button
                type="button"
                onClick={() => setPreviewViewport("desktop")}
                aria-pressed={previewViewport === "desktop"}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-sans text-xs font-semibold ${
                  previewViewport === "desktop" ? "bg-burgundy text-ivory" : "text-ink hover:bg-gold-pale"
                }`}
              >
                <Monitor aria-hidden="true" className="size-3.5" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport("mobile")}
                aria-pressed={previewViewport === "mobile"}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-sans text-xs font-semibold ${
                  previewViewport === "mobile" ? "bg-burgundy text-ivory" : "text-ink hover:bg-gold-pale"
                }`}
              >
                <Smartphone aria-hidden="true" className="size-3.5" />
                Mobile
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-gold/25 bg-cream/40 p-3 sm:p-4">
          <HeroPreview config={hero} viewport={previewViewport} resolvePreviewUrl={resolvePreviewUrl} />
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-[1.3rem] font-bold text-burgundy">Hero content &amp; CTAs</h2>
            <p className="font-sans text-xs text-umber">
              Edit the headline, subtitle badge, description and call-to-action buttons.
            </p>
          </div>
          <Toggle
            label="Enable hero section"
            checked={hero.enabled}
            onChange={(v) => set("enabled", v)}
          />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="hero-eyebrow" className={labelClass}>
              Subtitle / eyebrow badge
            </label>
            <input
              id="hero-eyebrow"
              value={hero.eyebrow}
              maxLength={80}
              onChange={(e) => set("eyebrow", e.target.value)}
              placeholder="e.g. Premium Dry Fruits & Nuts"
              className={inputClass}
            />
            <FieldError state={state} name="eyebrow" />
          </div>

          <div>
            <label htmlFor="hero-line1" className={labelClass}>
              Hero title — line 1 *
            </label>
            <input
              id="hero-line1"
              value={hero.headingLine1}
              maxLength={100}
              onChange={(e) => set("headingLine1", e.target.value)}
              className={inputClass}
            />
            <FieldError state={state} name="headingLine1" />
          </div>

          <div>
            <label htmlFor="hero-line2" className={labelClass}>
              Hero title — line 2 (gold-underlined, optional)
            </label>
            <input
              id="hero-line2"
              value={hero.headingLine2}
              maxLength={100}
              onChange={(e) => set("headingLine2", e.target.value)}
              placeholder="e.g. from Rayalaseema"
              className={inputClass}
            />
            <FieldError state={state} name="headingLine2" />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="hero-description" className={labelClass}>
              Description
            </label>
            <textarea
              id="hero-description"
              rows={3}
              maxLength={500}
              value={hero.description}
              onChange={(e) => set("description", e.target.value)}
              className={`${inputClass} h-auto py-2.5`}
            />
            <FieldError state={state} name="description" />
          </div>

          <div>
            <label htmlFor="hero-cta-label" className={labelClass}>
              Primary CTA label *
            </label>
            <input
              id="hero-cta-label"
              value={hero.primaryCtaLabel}
              maxLength={50}
              onChange={(e) => set("primaryCtaLabel", e.target.value)}
              className={inputClass}
            />
            <FieldError state={state} name="primaryCtaLabel" />
          </div>

          <div>
            <label htmlFor="hero-cta-href" className={labelClass}>
              Primary CTA destination *
            </label>
            <input
              id="hero-cta-href"
              value={hero.primaryCtaHref}
              maxLength={240}
              placeholder="/shop"
              onChange={(e) => set("primaryCtaHref", e.target.value)}
              className={inputClass}
            />
            <FieldError state={state} name="primaryCtaHref" />
          </div>

          <div>
            <label htmlFor="hero-sec-label" className={labelClass}>
              Secondary CTA label (optional)
            </label>
            <input
              id="hero-sec-label"
              value={hero.secondaryCtaLabel ?? ""}
              maxLength={50}
              placeholder="e.g. View Combos"
              onChange={(e) => set("secondaryCtaLabel", e.target.value || undefined)}
              className={inputClass}
            />
            <FieldError state={state} name="secondaryCtaLabel" />
          </div>

          <div>
            <label htmlFor="hero-sec-href" className={labelClass}>
              Secondary CTA destination (optional)
            </label>
            <input
              id="hero-sec-href"
              value={hero.secondaryCtaHref ?? ""}
              maxLength={240}
              placeholder="/categories/combos"
              onChange={(e) => set("secondaryCtaHref", e.target.value || undefined)}
              className={inputClass}
            />
            <FieldError state={state} name="secondaryCtaHref" />
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="mb-1 font-display text-[1.3rem] font-bold text-burgundy">Desktop media</h2>
        <p className="mb-4 font-sans text-xs text-umber">
          Choose an image or looping video stored privately in S3. Leaving image empty uses the default brand hero photograph.
        </p>

        <div className="space-y-4">
          <div>
            <span className={labelClass}>Desktop media type</span>
            <div className="flex flex-wrap gap-2">
              {(["image", "video"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={hero.desktopMediaType === mode}
                  onClick={() => set("desktopMediaType", mode)}
                  className={`inline-flex h-10 items-center rounded-xl border px-4 font-sans text-sm font-semibold ${
                    hero.desktopMediaType === mode
                      ? "border-burgundy bg-burgundy text-ivory"
                      : "border-gold/50 bg-ivory text-ink hover:bg-gold-pale"
                  }`}
                >
                  {mode === "image" ? "Image" : "Video (MP4 / WebM)"}
                </button>
              ))}
            </div>
          </div>

          {hero.desktopMediaType === "image" ? (
            <>
              <ImagePicker
                label="Desktop hero image"
                folder="homepage"
                mediaKind="image"
                confirmRemove
                value={hero.desktopImageKey ? [hero.desktopImageKey] : []}
                onChange={(k) => set("desktopImageKey", k[0])}
                onPreviewUrl={registerPreviewUrl}
                previews={previews}
                library={library}
                max={1}
                helpText="JPEG, PNG, WebP, AVIF or GIF. Leave empty to use the built-in default hero image."
              />
              <FieldError state={state} name="desktopImageKey" />
            </>
          ) : (
            <div className="space-y-4">
              <div>
                <ImagePicker
                  label="Desktop hero video"
                  folder="homepage"
                  mediaKind="video"
                  confirmRemove
                  value={hero.desktopVideoKey ? [hero.desktopVideoKey] : []}
                  onChange={(k) => set("desktopVideoKey", k[0])}
                  onPreviewUrl={registerPreviewUrl}
                  previews={previews}
                  library={library}
                  max={1}
                  helpText="MP4 or WebM (max 25 MB). Muted looping playback on desktop."
                />
                <FieldError state={state} name="desktopVideoKey" />
              </div>

              <div>
                <ImagePicker
                  label="Desktop video poster image (optional)"
                  folder="homepage"
                  mediaKind="image"
                  confirmRemove
                  value={hero.desktopPosterKey ? [hero.desktopPosterKey] : []}
                  onChange={(k) => set("desktopPosterKey", k[0])}
                  onPreviewUrl={registerPreviewUrl}
                  previews={previews}
                  library={library}
                  max={1}
                  helpText="Shown before the video begins playing."
                />
                <FieldError state={state} name="desktopPosterKey" />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="hero-desktop-alt" className={labelClass}>
              Media description (alt text)
            </label>
            <input
              id="hero-desktop-alt"
              value={hero.desktopImageAlt ?? ""}
              maxLength={220}
              onChange={(e) => set("desktopImageAlt", e.target.value || undefined)}
              placeholder="Describe the hero photograph or video for accessibility"
              className={inputClass}
            />
            <FieldError state={state} name="desktopImageAlt" />
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="mb-1 font-display text-[1.3rem] font-bold text-burgundy">Mobile media</h2>
        <p className="mb-4 font-sans text-xs text-umber">
          Use the desktop media on mobile screens or upload a dedicated vertical/cropped asset for smaller screens.
        </p>

        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["fallback", "Fallback to desktop media"],
                ["custom", "Use custom mobile media"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={hero.mobileMode === mode}
                onClick={() => set("mobileMode", mode)}
                className={`inline-flex h-10 items-center rounded-xl border px-4 font-sans text-sm font-semibold ${
                  hero.mobileMode === mode
                    ? "border-burgundy bg-burgundy text-ivory"
                    : "border-gold/50 bg-ivory text-ink hover:bg-gold-pale"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {hero.mobileMode === "custom" && (
            <div className="space-y-4 border-t border-gold/20 pt-4">
              <div>
                <span className={labelClass}>Mobile media type</span>
                <div className="flex flex-wrap gap-2">
                  {(["image", "video"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={hero.mobileMediaType === mode}
                      onClick={() => set("mobileMediaType", mode)}
                      className={`inline-flex h-10 items-center rounded-xl border px-4 font-sans text-sm font-semibold ${
                        hero.mobileMediaType === mode
                          ? "border-burgundy bg-burgundy text-ivory"
                          : "border-gold/50 bg-ivory text-ink hover:bg-gold-pale"
                      }`}
                    >
                      {mode === "image" ? "Image" : "Video (MP4 / WebM)"}
                    </button>
                  ))}
                </div>
              </div>

              {hero.mobileMediaType === "image" ? (
                <div>
                  <ImagePicker
                    label="Mobile hero image"
                    folder="homepage"
                    mediaKind="image"
                    confirmRemove
                    value={hero.mobileImageKey ? [hero.mobileImageKey] : []}
                    onChange={(k) => set("mobileImageKey", k[0])}
                    onPreviewUrl={registerPreviewUrl}
                    previews={previews}
                    library={library}
                    max={1}
                    helpText="Recommended 5:4 or 4:3 crop for mobile screens. Falls back to desktop media if empty."
                  />
                  <FieldError state={state} name="mobileImageKey" />
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <ImagePicker
                      label="Mobile hero video"
                      folder="homepage"
                      mediaKind="video"
                      confirmRemove
                      value={hero.mobileVideoKey ? [hero.mobileVideoKey] : []}
                      onChange={(k) => set("mobileVideoKey", k[0])}
                      onPreviewUrl={registerPreviewUrl}
                      previews={previews}
                      library={library}
                      max={1}
                      helpText="MP4 or WebM (max 25 MB)."
                    />
                    <FieldError state={state} name="mobileVideoKey" />
                  </div>
                  <div>
                    <ImagePicker
                      label="Mobile video poster image (optional)"
                      folder="homepage"
                      mediaKind="image"
                      confirmRemove
                      value={hero.mobilePosterKey ? [hero.mobilePosterKey] : []}
                      onChange={(k) => set("mobilePosterKey", k[0])}
                      onPreviewUrl={registerPreviewUrl}
                      previews={previews}
                      library={library}
                      max={1}
                    />
                    <FieldError state={state} name="mobilePosterKey" />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="hero-mobile-alt" className={labelClass}>
                  Mobile media alt text (optional)
                </label>
                <input
                  id="hero-mobile-alt"
                  value={hero.mobileImageAlt ?? ""}
                  maxLength={220}
                  onChange={(e) => set("mobileImageAlt", e.target.value || undefined)}
                  placeholder="Defaults to desktop media description if left blank"
                  className={inputClass}
                />
              </div>
            </div>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="mb-1 font-display text-[1.3rem] font-bold text-burgundy">Display &amp; layout controls</h2>
        <p className="mb-4 font-sans text-xs text-umber">
          Fine-tune media framing, alignment, and overlay strength while keeping the S.G.S King heritage aesthetic.
        </p>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="hero-focal" className={labelClass}>
              Media focal point
            </label>
            <select
              id="hero-focal"
              value={hero.focalPoint}
              onChange={(e) => set("focalPoint", e.target.value as HeroConfig["focalPoint"])}
              className={inputClass}
            >
              <option value="default">Brand default</option>
              <option value="center">Center</option>
              <option value="top">Top</option>
              <option value="bottom">Bottom</option>
              <option value="left">Left</option>
              <option value="right">Right</option>
            </select>
          </div>

          <div>
            <label htmlFor="hero-align" className={labelClass}>
              Content alignment
            </label>
            <select
              id="hero-align"
              value={hero.contentAlignment}
              onChange={(e) => set("contentAlignment", e.target.value as HeroConfig["contentAlignment"])}
              className={inputClass}
            >
              <option value="left">Left aligned (default)</option>
              <option value="center">Centered</option>
            </select>
          </div>

          <div>
            <label htmlFor="hero-placement" className={labelClass}>
              Desktop placement
            </label>
            <select
              id="hero-placement"
              value={hero.textPlacement}
              onChange={(e) => set("textPlacement", e.target.value as HeroConfig["textPlacement"])}
              className={inputClass}
            >
              <option value="media-right">Text left, media right</option>
              <option value="media-left">Media left, text right</option>
            </select>
          </div>

          <div>
            <label htmlFor="hero-overlay" className={labelClass}>
              Overlay strength
            </label>
            <select
              id="hero-overlay"
              value={hero.overlayStrength}
              onChange={(e) => set("overlayStrength", e.target.value as HeroConfig["overlayStrength"])}
              className={inputClass}
            >
              <option value="none">None</option>
              <option value="subtle">Subtle vignette (default)</option>
              <option value="medium">Medium</option>
              <option value="strong">Strong</option>
            </select>
          </div>
        </div>
      </Card>

      {state.errors && Object.keys(state.errors).length > 0 && (
        <ul role="alert" className="list-disc rounded-xl bg-[#fde8e6] py-3 pl-8 pr-4 font-sans text-sm text-burgundy">
          {Object.entries(state.errors).map(([k, m]) => (
            <li key={k}>
              {k}: {m}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={pending}>Save hero section</SubmitButton>
          {isDirty && (
            <button type="button" onClick={() => setHero(initial)} className={secondaryButton}>
              <RotateCcw aria-hidden="true" className="size-4" />
              Cancel unsaved edits
            </button>
          )}
        </div>
        <button type="button" onClick={() => setHero(DEFAULT_HERO_CONFIG)} className={secondaryButton}>
          Restore brand defaults
        </button>
      </div>
    </form>
  );
}
