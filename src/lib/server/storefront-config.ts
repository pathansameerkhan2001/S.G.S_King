import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import type { AnnouncementBarConfig, HeroConfig } from "@/lib/admin/schemas";
import {
  DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
  DEFAULT_HERO_CONFIG,
  resolveAnnouncementBarConfig,
  resolveHeroConfig,
} from "@/lib/storefront/cms";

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
 * Reads storefront Hero configuration from S3 (`config/homepage.json`),
 * cached with `cacheTag("hero")` and invalidated immediately when saved in Admin.
 */
export async function getStorefrontHero(): Promise<HeroConfig> {
  "use cache";
  cacheLife("hours");
  cacheTag("hero", "homepage");

  try {
    const doc = await readDoc("homepage");
    return resolveHeroConfig(doc.data?.hero);
  } catch (e) {
    if (!isRecoverableBackendError(e)) {
      console.error("[storefront] failed to read hero config, using default", e);
    }
    return DEFAULT_HERO_CONFIG;
  }
}
