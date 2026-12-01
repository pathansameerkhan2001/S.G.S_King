import { announcements, assets, hero } from "@/content/site";
import type {
  AnnouncementBarConfig,
  HeroConfig,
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

export const DEFAULT_HOMEPAGE_CONFIG: HomepageConfig = {
  hero: DEFAULT_HERO_CONFIG,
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

export function isLegacyHero(value: HomepageConfig["hero"]): value is LegacyHeroConfig {
  return "heading" in value && !("headingLine1" in value);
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
