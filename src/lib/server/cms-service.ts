import type { ActionState } from "@/components/admin/forms";
import { DEFAULT_STORE_SETTINGS } from "@/lib/admin/defaults";
import type { MediaKind } from "@/lib/admin/media-validation";
import {
  announcementBarInput,
  fieldErrors,
  heroInput,
  type AnnouncementBarConfig,
  type HeroConfig,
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

export type HeroMutationDeps = {
  requireSession: () => Promise<{ sub: string; email?: string } | null>;
  readHomepage: () => Promise<DocResult<HomepageConfig | null>>;
  writeHomepage: (data: HomepageConfig, expectedEtag: string | null) => Promise<void>;
  verifyMedia: (key: string, kind: MediaKind) => Promise<boolean>;
  invalidate: () => void | Promise<void>;
};

export type MutationOutcome =
  | { saved: true }
  | { saved: false; state: ActionState };

const HERO_MEDIA_FIELDS: { field: keyof HeroConfig; kind: MediaKind; label: string }[] = [
  { field: "desktopImageKey", kind: "image", label: "Desktop image" },
  { field: "desktopVideoKey", kind: "video", label: "Desktop video" },
  { field: "desktopPosterKey", kind: "image", label: "Desktop video poster" },
  { field: "mobileImageKey", kind: "image", label: "Mobile image" },
  { field: "mobileVideoKey", kind: "video", label: "Mobile video" },
  { field: "mobilePosterKey", kind: "image", label: "Mobile video poster" },
];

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

export async function saveHeroWithDeps(
  payload: { etag: string | null; data: unknown } | null,
  deps: HeroMutationDeps,
  mapError: (e: unknown) => ActionState,
): Promise<MutationOutcome> {
  const session = await deps.requireSession();
  if (!session) {
    return { saved: false, state: { ok: false, message: "Unauthorized. Please sign in as an administrator." } };
  }
  if (!payload) {
    return { saved: false, state: { ok: false, message: "Invalid form submission." } };
  }

  const parsed = heroInput.safeParse(payload.data);
  if (!parsed.success) {
    return {
      saved: false,
      state: { ok: false, errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields." },
    };
  }

  try {
    const mediaErrors: Record<string, string> = {};
    for (const { field, kind, label } of HERO_MEDIA_FIELDS) {
      const value = parsed.data[field];
      if (typeof value === "string" && value.length > 0) {
        const valid = await deps.verifyMedia(value, kind);
        if (!valid) {
          mediaErrors[field] = `${label} reference is missing from S3 or has an invalid file type.`;
        }
      }
    }
    if (Object.keys(mediaErrors).length > 0) {
      return {
        saved: false,
        state: { ok: false, errors: mediaErrors, message: "One or more selected media files could not be verified." },
      };
    }

    const current = await deps.readHomepage();
    if (current.etag !== payload.etag) {
      return {
        saved: false,
        state: { ok: false, message: "Homepage configuration was changed by someone else. Reload and try again." },
      };
    }

    const base: HomepageConfig = current.data ?? DEFAULT_HOMEPAGE_CONFIG;
    const next: HomepageConfig = {
      ...base,
      hero: parsed.data,
    };
    await deps.writeHomepage(next, current.etag);
    await deps.invalidate();
    return { saved: true };
  } catch (e) {
    return { saved: false, state: mapError(e) };
  }
}
