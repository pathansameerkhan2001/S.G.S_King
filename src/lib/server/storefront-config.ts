import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import type { Testimonial } from "@/content/testimonials";
import type { AnnouncementBarConfig, HeroSliderConfig } from "@/lib/admin/schemas";
import {
  DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
  DEFAULT_HERO_SLIDER_CONFIG,
  resolveAnnouncementBarConfig,
  resolveHeroSliderConfig,
} from "@/lib/storefront/cms";
import { publishedTestimonials } from "@/lib/storefront/reviews";

import { ConfigError } from "./env";
import { readDoc } from "./repo/documents";

function isRecoverableBackendError(e: unknown): boolean {
  if (e instanceof ConfigError) return true;
  const name = (e as { name?: string })?.name ?? "";
  const message = String((e as Error)?.message ?? "");
  return (
    name === "CredentialsProviderError" ||
    name === "AccessDenied" ||
    name === "AccessDeniedException" ||
    name === "NoSuchBucket" ||
    /credential/i.test(message)
  );
}

/**
 * Reads storefront Announcement Bar configuration from S3 (`config/settings.json`),
 * cached with `cacheTag("announcement-bar")` and invalidated immediately when saved in Admin.
 */
export async function getStorefrontAnnouncementBar(): Promise<AnnouncementBarConfig> {
  "use cache";
  cacheLife("hours");
  cacheTag("announcement-bar", "settings");

  try {
    const doc = await readDoc("settings");
    return resolveAnnouncementBarConfig(doc.data);
  } catch (e) {
    if (!isRecoverableBackendError(e)) {
      console.error("[storefront] failed to read announcement bar config, using default", e);
    }
    return DEFAULT_ANNOUNCEMENT_BAR_CONFIG;
  }
}

/**
 * Reads storefront Hero Slider configuration from S3 (`config/homepage.json`),
 * cached with `cacheTag("hero", "homepage")` and invalidated immediately when saved in Admin.
 */
export async function getStorefrontHeroSlider(): Promise<HeroSliderConfig> {
  "use cache";
  cacheLife("minutes");
  cacheTag("hero", "homepage");

  try {
    const doc = await readDoc("homepage");
    return resolveHeroSliderConfig(doc.data);
  } catch (e) {
    if (!isRecoverableBackendError(e)) {
      console.error("[storefront] failed to read hero slider config, using safe fallback", e);
    }
    return DEFAULT_HERO_SLIDER_CONFIG;
  }
}

/**
 * Published customer reviews from Admin (`config/reviews.json` in S3), cached with
 * `cacheTag("reviews")` and invalidated immediately when a review is saved or deleted.
 */
export async function getStorefrontReviews(): Promise<Testimonial[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("reviews");

  try {
    const doc = await readDoc("reviews");
    return publishedTestimonials(doc.data);
  } catch (e) {
    if (!isRecoverableBackendError(e)) {
      console.error("[storefront] failed to read customer reviews, hiding the section", e);
    }
    return [];
  }
}
