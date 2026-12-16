import type { ActionState } from "@/components/admin/forms";
import { DEFAULT_STORE_SETTINGS } from "@/lib/admin/defaults";
import type { MediaKind } from "@/lib/admin/media-validation";
import {
  announcementBarInput,
  fieldErrors,
  heroSliderInput,
  type AnnouncementBarConfig,
  type HeroSliderConfig,
  type HomepageConfig,
  type StoreSettings,
} from "@/lib/admin/schemas";
import { DEFAULT_HOMEPAGE_CONFIG } from "@/lib/storefront/cms";

export type DocResult<T> = { data: T; etag: string | null };

export type AnnouncementMutationDeps = {
  requireSession: () => Promise<{ sub: string; email?: string } | null>;
  readSettings: () => Promise<DocResult<StoreSettings | null>>;
  writeSettings: (data: StoreSettings, expectedEtag: string | null) => Promise<void>;
  invalidate: () => void | Promise<void>;
};

export type HeroSliderMutationDeps = {
  requireSession: () => Promise<{ sub: string; email?: string } | null>;
  readHomepage: () => Promise<DocResult<HomepageConfig | null>>;
  writeHomepage: (data: HomepageConfig, expectedEtag: string | null) => Promise<void>;
  verifyMedia: (key: string, kind: MediaKind) => Promise<boolean>;
  invalidate: () => void | Promise<void>;
};

export type MutationOutcome =
  | { saved: true }
  | { saved: false; state: ActionState };

export async function saveAnnouncementBarWithDeps(
  payload: { etag: string | null; data: unknown } | null,
  deps: AnnouncementMutationDeps,
  mapError: (e: unknown) => ActionState,
): Promise<MutationOutcome> {
  const session = await deps.requireSession();
  if (!session) {
    return { saved: false, state: { ok: false, message: "Unauthorized. Please sign in as an administrator." } };
  }
  if (!payload) {
    return { saved: false, state: { ok: false, message: "Invalid form submission." } };
  }

  const parsed = announcementBarInput.safeParse(payload.data);
  if (!parsed.success) {
    return {
      saved: false,
      state: { ok: false, errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields." },
    };
  }

  const normalized: AnnouncementBarConfig = {
    ...parsed.data,
    items: parsed.data.items.map((item) => ({ ...item, label: item.label.trim() })).filter((item) => item.label.length > 0),
  };

  try {
    const current = await deps.readSettings();
    if (current.etag !== payload.etag) {
      return {
        saved: false,
        state: { ok: false, message: "Store settings were changed by someone else. Reload and try again." },
      };
    }

    const base: StoreSettings = current.data ?? DEFAULT_STORE_SETTINGS;
    const next: StoreSettings = {
      ...base,
      announcementBar: normalized,
      announcement: normalized.items.map((item) => item.label).slice(0, 8),
    };
    await deps.writeSettings(next, current.etag);
    await deps.invalidate();
    return { saved: true };
  } catch (e) {
    return { saved: false, state: mapError(e) };
  }
}

export async function saveHeroSliderWithDeps(
  payload: { etag: string | null; data: unknown } | null,
  deps: HeroSliderMutationDeps,
  mapError: (e: unknown) => ActionState,
): Promise<MutationOutcome> {
  const session = await deps.requireSession();
  if (!session) {
    return { saved: false, state: { ok: false, message: "Unauthorized. Please sign in as an administrator." } };
  }
  if (!payload) {
    return { saved: false, state: { ok: false, message: "Invalid form submission." } };
  }

  const parsed = heroSliderInput.safeParse(payload.data);
  if (!parsed.success) {
    return {
      saved: false,
      state: { ok: false, errors: fieldErrors(parsed.error), message: "Please fix the highlighted slide fields." },
    };
  }

  const ids = parsed.data.slides.map((s) => s.id);
  if (new Set(ids).size !== ids.length) {
    return {
      saved: false,
      state: { ok: false, message: "Slide IDs must be unique." },
    };
  }

  try {
    const mediaErrors: Record<string, string> = {};
    for (let i = 0; i < parsed.data.slides.length; i++) {
      const slide = parsed.data.slides[i];
      if (slide.desktopImageKey) {
        const valid = await deps.verifyMedia(slide.desktopImageKey, "image");
        if (!valid) {
          mediaErrors[`slides.${i}.desktopImageKey`] = `Slide ${i + 1} desktop image is missing from S3 or invalid.`;
        }
      }
      if (slide.mobileImageKey) {
        const valid = await deps.verifyMedia(slide.mobileImageKey, "image");
        if (!valid) {
          mediaErrors[`slides.${i}.mobileImageKey`] = `Slide ${i + 1} mobile image is missing from S3 or invalid.`;
        }
      }
    }
    const video = parsed.data.video;
    if (video) {
      const checks: [keyof typeof video, string, "image" | "video"][] = [
        ["desktopVideoKey", "Hero video", "video"],
        ["mobileVideoKey", "Mobile hero video", "video"],
        ["posterKey", "Video poster image", "image"],
        ["mobilePosterKey", "Mobile poster image", "image"],
      ];
      for (const [field, label, kind] of checks) {
        const key = video[field];
        if (typeof key === "string" && !(await deps.verifyMedia(key, kind))) {
          mediaErrors[`video.${field}`] = `${label} is missing from S3 or invalid.`;
        }
      }
    }
    if (Object.keys(mediaErrors).length > 0) {
      return {
        saved: false,
        state: { ok: false, errors: mediaErrors, message: "One or more hero media files could not be verified in S3." },
      };
    }

    const current = await deps.readHomepage();
    if (current.etag !== payload.etag) {
      return {
        saved: false,
        state: { ok: false, message: "Homepage configuration was changed by someone else. Reload and try again." },
      };
    }

    const normalizedSlider: HeroSliderConfig = {
      ...parsed.data,
      slides: parsed.data.slides.map((slide, index) => ({
        ...slide,
        displayOrder: index,
      })),
      ...(video
        ? {
            // Keep only the fields of the chosen source, so a stale upload/URL can't resurface.
            video: {
              ...video,
              ...(video.source === "url"
                ? { desktopVideoKey: undefined, mobileVideoKey: undefined }
                : { desktopVideoUrl: undefined, mobileVideoUrl: undefined }),
            },
          }
        : {}),
    };

    const base: HomepageConfig = current.data ?? DEFAULT_HOMEPAGE_CONFIG;
    const next: HomepageConfig = {
      ...base,
      heroSlider: normalizedSlider,
    };
    await deps.writeHomepage(next, current.etag);
    await deps.invalidate();
    return { saved: true };
  } catch (e) {
    return { saved: false, state: mapError(e) };
  }
}
