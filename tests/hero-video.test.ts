import assert from "node:assert/strict";
import test from "node:test";

import { heroSliderInput, heroVideoInput } from "@/lib/admin/schemas";
import type { HeroSliderConfig, HomepageConfig } from "@/lib/admin/schemas";
import { saveHeroSliderWithDeps } from "@/lib/server/cms-service";
import { DEFAULT_HERO_SLIDER_CONFIG, resolveHeroSliderConfig, resolveStorefrontHeroVideo } from "@/lib/storefront/cms";

const VIDEO = "media/homepage/2026/12/hero-clip.mp4";
const MOBILE_VIDEO = "media/homepage/2026/12/hero-clip-mobile.webm";
const POSTER = "media/homepage/2026/12/hero-poster.jpg";
const SLIDE_IMG = "media/homepage/2026/12/slide-one.jpg";
const resolveUrl = (key?: string) => (key ? `/api/media/${key.slice("media/".length)}` : undefined);

const slider = (video: Partial<NonNullable<HeroSliderConfig["video"]>> | undefined, extra: Partial<HeroSliderConfig> = {}): HeroSliderConfig => ({
  ...DEFAULT_HERO_SLIDER_CONFIG,
  ...extra,
  ...(video ? { video: { enabled: true, source: "upload", heading: "", subtitle: "", ...video } } : {}),
});

test("hero video schema: requires a source when enabled, accepts only direct https video links, CTA fields as a pair", () => {
  assert.equal(heroVideoInput.safeParse({ enabled: false }).success, true, "disabled video needs nothing");
  assert.equal(heroVideoInput.safeParse({ enabled: true, source: "upload" }).success, false);
  assert.equal(heroVideoInput.safeParse({ enabled: true, source: "upload", desktopVideoKey: VIDEO }).success, true);
  assert.equal(heroVideoInput.safeParse({ enabled: true, source: "upload", desktopVideoKey: POSTER }).success, false, "image key is not a video");
  assert.equal(heroVideoInput.safeParse({ enabled: true, source: "upload", desktopVideoKey: VIDEO, posterKey: VIDEO }).success, false, "video key is not a poster");
  assert.equal(heroVideoInput.safeParse({ enabled: true, source: "url" }).success, false);

  const url = (desktopVideoUrl: string) => heroVideoInput.safeParse({ enabled: true, source: "url", desktopVideoUrl }).success;
  assert.equal(url("https://cdn.example.com/videos/hero.mp4"), true);
  assert.equal(url("https://cdn.example.com/videos/hero.webm?v=2"), true);
  assert.equal(url("http://cdn.example.com/hero.mp4"), false, "http rejected");
  assert.equal(url("https://www.youtube.com/watch?v=abc123"), false, "page links rejected");
  assert.equal(url("https://user:pass@cdn.example.com/hero.mp4"), false, "credentials rejected");
  assert.equal(url("javascript:alert(1)//.mp4"), false);
  assert.equal(url(`https://cdn.example.com/${"a".repeat(500)}.mp4`), false, "length capped");

  assert.equal(heroVideoInput.safeParse({ enabled: false, ctaLabel: "Shop now" }).success, false);
  assert.equal(heroVideoInput.safeParse({ enabled: false, ctaHref: "/products" }).success, false);
  assert.equal(heroVideoInput.safeParse({ enabled: false, ctaLabel: "Shop now", ctaHref: "/products" }).success, true);
  assert.equal(heroVideoInput.safeParse({ enabled: false, ctaLabel: "Go", ctaHref: "javascript:alert(1)" }).success, false);
  assert.equal(heroVideoInput.safeParse({ enabled: false, heading: "x".repeat(121) }).success, false);

  // Older homepage documents without a video still parse.
  assert.equal(heroSliderInput.safeParse({ ...DEFAULT_HERO_SLIDER_CONFIG }).success, true);
});

test("storefront hero video: off/disabled/no source → null so the image slider stays the fallback", () => {
  assert.equal(resolveStorefrontHeroVideo(slider(undefined), resolveUrl), null);
  assert.equal(resolveStorefrontHeroVideo(slider({ enabled: false, desktopVideoKey: VIDEO }), resolveUrl), null);
  assert.equal(resolveStorefrontHeroVideo(slider({ desktopVideoKey: VIDEO }, { enabled: false }), resolveUrl), null, "whole hero disabled");
  assert.equal(resolveStorefrontHeroVideo(slider({ source: "upload" }), resolveUrl), null);
  // A URL left over from the other source is ignored.
  assert.equal(resolveStorefrontHeroVideo(slider({ source: "upload", desktopVideoUrl: "https://cdn.example.com/a.mp4" }), resolveUrl), null);
});

test("storefront hero video: uploaded file, mobile fallback, poster fallbacks and overlay text", () => {
  const withSlide = slider(
    { desktopVideoKey: VIDEO, heading: "  Taste of Rayalaseema  ", subtitle: "Fresh batches", ctaLabel: "Shop now", ctaHref: "/products" },
    { slides: [{ id: "s1", desktopImageKey: SLIDE_IMG, enabled: true, published: true, displayOrder: 0 }] },
  );
  const v = resolveStorefrontHeroVideo(withSlide, resolveUrl);
  assert.ok(v);
  assert.deepEqual(v.desktop, { src: "/api/media/homepage/2026/12/hero-clip.mp4", type: "video/mp4" });
  assert.deepEqual(v.mobile, v.desktop, "mobile falls back to the desktop file");
  assert.equal(v.desktopPoster, "/api/media/homepage/2026/12/slide-one.jpg", "poster falls back to the first live slide");
  assert.equal(v.heading, "Taste of Rayalaseema");
  assert.deepEqual(v.cta, { label: "Shop now", href: "/products" });

  const own = resolveStorefrontHeroVideo(slider({ desktopVideoKey: VIDEO, mobileVideoKey: MOBILE_VIDEO, posterKey: POSTER }), resolveUrl);
  assert.ok(own);
  assert.deepEqual(own.mobile, { src: "/api/media/homepage/2026/12/hero-clip-mobile.webm", type: "video/webm" });
  assert.equal(own.desktopPoster, "/api/media/homepage/2026/12/hero-poster.jpg");
  assert.equal(own.mobilePoster, own.desktopPoster, "mobile poster falls back to the desktop poster");
  assert.equal(own.cta, undefined);

  const bare = resolveStorefrontHeroVideo(slider({ desktopVideoKey: VIDEO }), resolveUrl);
  assert.ok(bare?.desktopPoster, "built-in hero photo is the last poster fallback");
});

test("storefront hero video: external URL source", () => {
  const v = resolveStorefrontHeroVideo(slider({ source: "url", desktopVideoUrl: "https://cdn.example.com/v/hero.webm?x=1", desktopVideoKey: VIDEO }), resolveUrl);
  assert.ok(v);
  assert.deepEqual(v.desktop, { src: "https://cdn.example.com/v/hero.webm?x=1", type: "video/webm" });
});

test("homepage config: video settings survive a round trip and older documents have none", () => {
  const homepage = { heroSlider: { ...DEFAULT_HERO_SLIDER_CONFIG, video: { enabled: true, source: "upload", desktopVideoKey: VIDEO } } } as unknown as HomepageConfig;
  const resolved = resolveHeroSliderConfig(homepage);
  assert.equal(resolved.video?.desktopVideoKey, VIDEO);
  assert.equal(resolved.video?.heading, "", "defaults fill missing fields");
  assert.equal(resolveHeroSliderConfig({ heroSlider: { ...DEFAULT_HERO_SLIDER_CONFIG } } as unknown as HomepageConfig).video, undefined);
});

function deps(overrides: { verifyMedia?: (key: string, kind: string) => Promise<boolean> } = {}) {
  const writes: HomepageConfig[] = [];
  const checked: [string, string][] = [];
  return {
    writes,
    checked,
    deps: {
      requireSession: async () => ({ sub: "admin-1" }),
      readHomepage: async () => ({ data: null, etag: null }),
      writeHomepage: async (data: HomepageConfig) => {
        writes.push(data);
      },
      verifyMedia: async (key: string, kind: string) => {
        checked.push([key, kind]);
        return overrides.verifyMedia ? overrides.verifyMedia(key, kind) : true;
      },
      invalidate: () => {},
    },
  };
}
const mapError = (e: unknown) => ({ ok: false as const, message: String(e) });

test("saving the hero: uploaded video and poster are verified in S3 with the right kind before publishing", async () => {
  const ok = deps();
  const outcome = await saveHeroSliderWithDeps(
    { etag: null, data: { ...DEFAULT_HERO_SLIDER_CONFIG, video: { enabled: true, source: "upload", desktopVideoKey: VIDEO, posterKey: POSTER, desktopVideoUrl: "https://cdn.example.com/old.mp4" } } },
    ok.deps,
    mapError,
  );
  assert.deepEqual(outcome, { saved: true });
  assert.deepEqual(ok.checked, [
    [VIDEO, "video"],
    [POSTER, "image"],
  ]);
  const saved = ok.writes[0].heroSlider?.video;
  assert.equal(saved?.desktopVideoKey, VIDEO);
  assert.equal(saved?.desktopVideoUrl, undefined, "the unused source is dropped on save");

  const missing = deps({ verifyMedia: async (key) => key !== VIDEO });
  const failed = await saveHeroSliderWithDeps(
    { etag: null, data: { ...DEFAULT_HERO_SLIDER_CONFIG, video: { enabled: true, source: "upload", desktopVideoKey: VIDEO } } },
    missing.deps,
    mapError,
  );
  assert.equal(failed.saved, false);
  assert.ok(!failed.saved && failed.state.errors?.["video.desktopVideoKey"]);
  assert.equal(missing.writes.length, 0, "nothing published when the video is missing");

  const invalid = deps();
  const rejected = await saveHeroSliderWithDeps({ etag: null, data: { ...DEFAULT_HERO_SLIDER_CONFIG, video: { enabled: true, source: "url" } } }, invalid.deps, mapError);
  assert.equal(rejected.saved, false);
  assert.equal(invalid.writes.length, 0);
});

test("removing the hero video: saving it disabled keeps the slider as the live hero", async () => {
  const d = deps();
  const outcome = await saveHeroSliderWithDeps({ etag: null, data: { ...DEFAULT_HERO_SLIDER_CONFIG, video: { enabled: false, source: "upload" } } }, d.deps, mapError);
  assert.deepEqual(outcome, { saved: true });
  assert.deepEqual(d.checked, []);
  const stored = resolveHeroSliderConfig(d.writes[0]);
  assert.equal(resolveStorefrontHeroVideo(stored, resolveUrl), null);
});
