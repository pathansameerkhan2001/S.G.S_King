import { announcements, assets, hero } from "@/content/site";
import type {
  AnnouncementBarConfig,
  HeroConfig,
  HeroSliderConfig,
  HeroVideoConfig,
  HomepageConfig,
  LegacyHeroConfig,
  StoreSettings,
} from "@/lib/admin/schemas";

export const DEFAULT_ANNOUNCEMENT_BAR_CONFIG: AnnouncementBarConfig = {
  enabled: true,
  items: announcements.map((a, index) => ({
    id: `default-${index + 1}`,
    label: a.label,
    icon: a.icon ?? "none",
    highlight: Boolean(a.highlight),
  })),
  displayMode: "auto",
  scrollDurationSeconds: 32,
  bgColor: "#650a16",
  textColor: "#fff9f0",
};

export const DEFAULT_HERO_CONFIG: HeroConfig = {
  enabled: true,
  eyebrow: hero.eyebrow,
  headingLine1: hero.headingLine1,
  headingLine2: hero.headingLine2,
  description: hero.description,
  primaryCtaLabel: hero.primaryCta.label,
  primaryCtaHref: hero.primaryCta.href,
  secondaryCtaLabel: undefined,
  secondaryCtaHref: undefined,
  desktopMediaType: "image",
  desktopImageKey: undefined,
  desktopImageAlt: assets.hero.alt,
  desktopVideoKey: undefined,
  desktopPosterKey: undefined,
  mobileMode: "fallback",
  mobileMediaType: "image",
  mobileImageKey: undefined,
  mobileImageAlt: undefined,
  mobileVideoKey: undefined,
  mobilePosterKey: undefined,
  focalPoint: "default",
  contentAlignment: "left",
  textPlacement: "media-right",
  overlayStrength: "subtle",
};

export const DEFAULT_HERO_SLIDER_CONFIG: HeroSliderConfig = {
  enabled: true,
  autoplaySeconds: 5,
  transitionStyle: "fade",
  slides: [],
};

export const DEFAULT_HOMEPAGE_CONFIG: HomepageConfig = {
  hero: DEFAULT_HERO_CONFIG,
  heroSlider: DEFAULT_HERO_SLIDER_CONFIG,
  featuredProductIds: [],
  collectionOrder: [],
  promoSections: [],
};

/** Maps a private S3 media key (`media/...`) to the safe storefront streaming route. */
export function storefrontMediaUrl(key?: string): string | undefined {
  if (!key || !key.startsWith("media/")) return undefined;
  return `/api/${key}`;
}

export function videoMimeType(key: string): "video/mp4" | "video/webm" {
  return key.toLowerCase().endsWith(".webm") ? "video/webm" : "video/mp4";
}

export function resolveAnnouncementBarConfig(settings?: StoreSettings | null): AnnouncementBarConfig {
  if (settings?.announcementBar) {
    return {
      ...DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
      ...settings.announcementBar,
      items: settings.announcementBar.items
        .map((item, idx) => ({
          id: item.id || `item-${idx + 1}`,
          label: item.label.trim(),
          icon: item.icon ?? "none",
          highlight: Boolean(item.highlight),
        }))
        .filter((item) => item.label.length > 0),
    };
  }

  if (settings?.announcement && settings.announcement.length > 0) {
    const items = settings.announcement
      .map((label, idx) => ({
        id: `legacy-${idx + 1}`,
        label: label.trim(),
        icon: "none" as const,
        highlight: false,
      }))
      .filter((item) => item.label.length > 0);
    return {
      ...DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
      items,
    };
  }

  return DEFAULT_ANNOUNCEMENT_BAR_CONFIG;
}

export function isLegacyHero(value?: HomepageConfig["hero"] | null): value is LegacyHeroConfig {
  return Boolean(value && "heading" in value && !("headingLine1" in value));
}

export function resolveHeroConfig(rawHero?: HomepageConfig["hero"] | null): HeroConfig {
  if (!rawHero) return DEFAULT_HERO_CONFIG;

  if (isLegacyHero(rawHero)) {
    const defaultCombined = `${hero.headingLine1} ${hero.headingLine2}`;
    const isDefaultHeading = rawHero.heading.trim() === defaultCombined;
    return {
      ...DEFAULT_HERO_CONFIG,
      eyebrow: rawHero.eyebrow ?? DEFAULT_HERO_CONFIG.eyebrow,
      headingLine1: isDefaultHeading ? hero.headingLine1 : rawHero.heading,
      headingLine2: isDefaultHeading ? hero.headingLine2 : "",
      description: rawHero.subheading ?? DEFAULT_HERO_CONFIG.description,
      primaryCtaLabel: rawHero.ctaLabel || DEFAULT_HERO_CONFIG.primaryCtaLabel,
      primaryCtaHref: rawHero.ctaHref || DEFAULT_HERO_CONFIG.primaryCtaHref,
      desktopMediaType: "image",
      desktopImageKey: rawHero.imageKey,
    };
  }

  return {
    ...DEFAULT_HERO_CONFIG,
    ...rawHero,
    headingLine2: rawHero.headingLine2 ?? "",
    eyebrow: rawHero.eyebrow ?? "",
    description: rawHero.description ?? "",
  };
}

export type ResolvedMediaSlot = {
  type: "image" | "video";
  src: string;
  alt: string;
  posterSrc?: string;
  mimeType?: "video/mp4" | "video/webm";
  isDefaultAsset: boolean;
};

export function resolveHeroMedia(
  config: HeroConfig,
  resolveUrl: (key?: string) => string | undefined = storefrontMediaUrl,
): { desktop: ResolvedMediaSlot; mobile: ResolvedMediaSlot } {
  const desktopVideoUrl = config.desktopMediaType === "video" ? resolveUrl(config.desktopVideoKey) : undefined;
  const desktopPosterUrl = resolveUrl(config.desktopPosterKey) ?? resolveUrl(config.desktopImageKey);
  const desktopImageUrl = resolveUrl(config.desktopImageKey);

  const desktop: ResolvedMediaSlot =
    desktopVideoUrl && config.desktopVideoKey
      ? {
          type: "video",
          src: desktopVideoUrl,
          alt: config.desktopImageAlt?.trim() || assets.hero.alt,
          posterSrc: desktopPosterUrl ?? assets.hero.src,
          mimeType: videoMimeType(config.desktopVideoKey),
          isDefaultAsset: false,
        }
      : desktopImageUrl
        ? {
            type: "image",
            src: desktopImageUrl,
            alt: config.desktopImageAlt?.trim() || assets.hero.alt,
            isDefaultAsset: false,
          }
        : {
            type: "image",
            src: assets.hero.src,
            alt: config.desktopImageAlt?.trim() || assets.hero.alt,
            isDefaultAsset: true,
          };

  if (config.mobileMode === "fallback") {
    return {
      desktop,
      mobile: {
        ...desktop,
        alt: config.mobileImageAlt?.trim() || desktop.alt,
      },
    };
  }

  const mobileVideoUrl = config.mobileMediaType === "video" ? resolveUrl(config.mobileVideoKey) : undefined;
  const mobilePosterUrl = resolveUrl(config.mobilePosterKey) ?? resolveUrl(config.mobileImageKey);
  const mobileImageUrl = resolveUrl(config.mobileImageKey);

  const mobile: ResolvedMediaSlot =
    mobileVideoUrl && config.mobileVideoKey
      ? {
          type: "video",
          src: mobileVideoUrl,
          alt: config.mobileImageAlt?.trim() || desktop.alt,
          posterSrc: mobilePosterUrl ?? (desktop.type === "image" ? desktop.src : desktop.posterSrc ?? assets.hero.src),
          mimeType: videoMimeType(config.mobileVideoKey),
          isDefaultAsset: false,
        }
      : mobileImageUrl
        ? {
            type: "image",
            src: mobileImageUrl,
            alt: config.mobileImageAlt?.trim() || desktop.alt,
            isDefaultAsset: false,
          }
        : {
            ...desktop,
            alt: config.mobileImageAlt?.trim() || desktop.alt,
          };

  return { desktop, mobile };
}

export type ResolvedHeroSlide = {
  id: string;
  desktopSrc: string;
  mobileSrc: string;
  alt: string;
  isFallback: boolean;
};

/**
 * Authoritative homepage hero slider config.
 * Deliberately never falls back to legacy text-hero config (`homepage.hero`)
 * so old text/CTA hero settings cannot override the image-only slider.
 */
export function resolveHeroSliderConfig(homepage?: HomepageConfig | null): HeroSliderConfig {
  const raw = homepage?.heroSlider;
  if (!raw) return DEFAULT_HERO_SLIDER_CONFIG;

  const slides = [...(raw.slides ?? [])]
    .map((slide, index) => ({
      ...slide,
      enabled: slide.enabled ?? true,
      published: slide.published ?? false,
      displayOrder: Number.isFinite(slide.displayOrder) ? slide.displayOrder : index,
    }))
    .sort((a, b) => a.displayOrder - b.displayOrder);

  return {
    enabled: raw.enabled ?? true,
    autoplaySeconds: Math.min(15, Math.max(3, Number(raw.autoplaySeconds) || 5)),
    transitionStyle: raw.transitionStyle === "slide" ? "slide" : "fade",
    slides,
    ...(raw.video ? { video: { ...DEFAULT_HERO_VIDEO_CONFIG, ...raw.video } } : {}),
  };
}

export const DEFAULT_HERO_VIDEO_CONFIG: HeroVideoConfig = {
  enabled: false,
  source: "upload",
  heading: "",
  subtitle: "",
};

export type ResolvedHeroVideo = {
  desktop: { src: string; type?: "video/mp4" | "video/webm" };
  mobile: { src: string; type?: "video/mp4" | "video/webm" };
  desktopPoster: string;
  mobilePoster: string;
  heading: string;
  subtitle: string;
  cta?: { label: string; href: string };
};

const urlMimeType = (url: string) => {
  try {
    return videoMimeType(new URL(url).pathname);
  } catch {
    return undefined;
  }
};

/**
 * Resolves the hero video when it is enabled and has a playable source;
 * otherwise null (the homepage then shows the image slider). Posters fall back
 * to the first live slide image, then the built-in hero photo.
 */
export function resolveStorefrontHeroVideo(
  config: HeroSliderConfig,
  resolveUrl: (key?: string) => string | undefined = storefrontMediaUrl,
): ResolvedHeroVideo | null {
  const v = config.video;
  if (!config.enabled || !v?.enabled) return null;

  const pick = (key?: string, url?: string) =>
    v.source === "url"
      ? url
        ? { src: url, type: urlMimeType(url) }
        : undefined
      : key && resolveUrl(key)
        ? { src: resolveUrl(key)!, type: videoMimeType(key) }
        : undefined;
  const desktop = pick(v.desktopVideoKey, v.desktopVideoUrl);
  if (!desktop) return null;
  const mobile = pick(v.mobileVideoKey, v.mobileVideoUrl) ?? desktop;

  const slides = resolveStorefrontHeroSlides(config, resolveUrl);
  const firstSlide = slides[0];
  const desktopPoster = resolveUrl(v.posterKey) ?? firstSlide?.desktopSrc ?? assets.hero.src;
  const mobilePoster = resolveUrl(v.mobilePosterKey) ?? resolveUrl(v.posterKey) ?? firstSlide?.mobileSrc ?? desktopPoster;

  return {
    desktop,
    mobile,
    desktopPoster,
    mobilePoster,
    heading: v.heading?.trim() ?? "",
    subtitle: v.subtitle?.trim() ?? "",
    ...(v.ctaLabel && v.ctaHref ? { cta: { label: v.ctaLabel, href: v.ctaHref } } : {}),
  };
}

/**
 * Resolves only published + enabled slides in Admin-defined order.
 * If 0 published + enabled slides exist (while slider is enabled), returns the safe
 * built-in hero fallback image with no text/CTA overlays.
 */
export function resolveStorefrontHeroSlides(
  config: HeroSliderConfig,
  resolveUrl: (key?: string) => string | undefined = storefrontMediaUrl,
): ResolvedHeroSlide[] {
  if (!config.enabled) return [];

  const active = [...config.slides]
    .filter((slide) => slide.published && slide.enabled)
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .flatMap((slide): ResolvedHeroSlide[] => {
      const desktopUrl = resolveUrl(slide.desktopImageKey);
      const mobileUrl = resolveUrl(slide.mobileImageKey);
      const desktopSrc = desktopUrl ?? mobileUrl;
      const mobileSrc = mobileUrl ?? desktopUrl;
      if (!desktopSrc || !mobileSrc) return [];
      return [
        {
          id: slide.id,
          desktopSrc,
          mobileSrc,
          alt: assets.hero.alt,
          isFallback: false,
        },
      ];
    });

  if (active.length > 0) return active;

  return [
    {
      id: "fallback",
      desktopSrc: assets.hero.src,
      mobileSrc: assets.hero.src,
      alt: assets.hero.alt,
      isFallback: true,
    },
  ];
}

export function heroFocalPointClass(focalPoint: HeroConfig["focalPoint"], desktop: boolean): string {
  switch (focalPoint) {
    case "center":
      return "object-center";
    case "top":
      return "object-top";
    case "bottom":
      return "object-bottom";
    case "left":
      return "object-left";
    case "right":
      return "object-right";
    case "default":
    default:
      return desktop ? "object-[24%_center]" : "object-[50%_58%]";
  }
}

export function heroOverlayClass(strength: HeroConfig["overlayStrength"]): string | null {
  switch (strength) {
    case "none":
      return null;
    case "medium":
      return "bg-[radial-gradient(ellipse_at_70%_40%,rgb(53_23_15_/_0.12),rgba(101,10,22,0.28))]";
    case "strong":
      return "bg-[linear-gradient(180deg,rgba(53,23,15,0.22),rgba(101,10,22,0.42))]";
    case "subtle":
    default:
      return "bg-[radial-gradient(ellipse_at_70%_40%,transparent_55%,rgba(101,10,22,0.12))]";
  }
}
