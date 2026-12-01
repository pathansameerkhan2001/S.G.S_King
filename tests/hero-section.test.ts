import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { HeroContent } from "@/components/home/hero/HeroContent";
import { HeroImage } from "@/components/home/hero/HeroImage";
import { detectMediaSignature } from "@/lib/admin/media-validation";
import { heroInput, type HeroConfig, type HomepageConfig } from "@/lib/admin/schemas";
import { saveHeroWithDeps } from "@/lib/server/cms-service";
import {
  DEFAULT_HERO_CONFIG,
  DEFAULT_HOMEPAGE_CONFIG,
  resolveHeroConfig,
  resolveHeroMedia,
} from "@/lib/storefront/cms";

test("Hero defaults and legacy homepage.json migration work cleanly", () => {
  const def = resolveHeroConfig(null);
  assert.equal(def.enabled, true);
  assert.equal(def.headingLine1, "Nature’s Goodness");
  assert.equal(def.headingLine2, "from Rayalaseema");
  assert.equal(def.primaryCtaHref, "/shop");

  const legacy = resolveHeroConfig({
    eyebrow: "Legacy Eyebrow",
    heading: "Fresh Harvest",
    subheading: "Direct from farms",
    ctaLabel: "Shop Now",
    ctaHref: "/shop",
    imageKey: "media/homepage/2026/11/abc123.jpg",
  });
  assert.equal(legacy.headingLine1, "Fresh Harvest");
  assert.equal(legacy.headingLine2, "");
  assert.equal(legacy.description, "Direct from farms");
  assert.equal(legacy.desktopImageKey, "media/homepage/2026/11/abc123.jpg");
});

test("Hero media resolution supports desktop image, desktop video, mobile custom media, and mobile fallback", () => {
  const desktopImgConfig: HeroConfig = {
    ...DEFAULT_HERO_CONFIG,
    desktopMediaType: "image",
    desktopImageKey: "media/homepage/2026/12/desk-1.webp",
    mobileMode: "fallback",
  };
  const imgMedia = resolveHeroMedia(desktopImgConfig);
  assert.equal(imgMedia.desktop.type, "image");
  assert.equal(imgMedia.desktop.src, "/api/media/homepage/2026/12/desk-1.webp");
  assert.equal(imgMedia.mobile.src, "/api/media/homepage/2026/12/desk-1.webp");

  const customMobileVideo: HeroConfig = {
    ...DEFAULT_HERO_CONFIG,
    desktopMediaType: "video",
    desktopVideoKey: "media/homepage/2026/12/hero-desk.mp4",
    desktopPosterKey: "media/homepage/2026/12/hero-poster.jpg",
    mobileMode: "custom",
    mobileMediaType: "image",
    mobileImageKey: "media/homepage/2026/12/hero-mobile.jpg",
  };
  const customMedia = resolveHeroMedia(customMobileVideo);
  assert.equal(customMedia.desktop.type, "video");
  assert.equal(customMedia.desktop.src, "/api/media/homepage/2026/12/hero-desk.mp4");
  assert.equal(customMedia.desktop.posterSrc, "/api/media/homepage/2026/12/hero-poster.jpg");
  assert.equal(customMedia.desktop.mimeType, "video/mp4");
  assert.equal(customMedia.mobile.type, "image");
  assert.equal(customMedia.mobile.src, "/api/media/homepage/2026/12/hero-mobile.jpg");
});

test("Hero content and media render updated title, CTAs, video, and mobile fallback markup", () => {
  const config: HeroConfig = {
    ...DEFAULT_HERO_CONFIG,
    eyebrow: "Ugadi Special",
    headingLine1: "Royal Dry Fruits",
    headingLine2: "Handpicked Daily",
    description: "Roasted nuts and traditional Rayalaseema sweets.",
    primaryCtaLabel: "Shop Gifts",
    primaryCtaHref: "/categories/combos",
    secondaryCtaLabel: "Our Story",
    secondaryCtaHref: "/about",
    desktopMediaType: "video",
    desktopVideoKey: "media/homepage/2026/12/promo.webm",
    mobileMode: "fallback",
  };

  const contentHtml = renderToStaticMarkup(
    React.createElement(HeroContent, { headingId: "hero-heading", config }),
  );
  const mediaHtml = renderToStaticMarkup(React.createElement(HeroImage, { config }));

  assert.match(contentHtml, /Ugadi Special/);
  assert.match(contentHtml, /Royal Dry Fruits/);
  assert.match(contentHtml, /Handpicked Daily/);
  assert.match(contentHtml, /href="\/categories\/combos"/);
  assert.match(contentHtml, /Shop Gifts/);
  assert.match(contentHtml, /href="\/about"/);
  assert.match(contentHtml, /Our Story/);
  assert.match(mediaHtml, /<video/);
  assert.match(mediaHtml, /\/api\/media\/homepage\/2026\/12\/promo\.webm/);
  assert.match(mediaHtml, /video\/webm/);
});

test("Magic-byte media signature validation distinguishes images and MP4/WebM videos", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const mp4 = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
  const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d]);
  const avif = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66]);
  const spoofed = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00]);

  assert.equal(detectMediaSignature(jpeg, ["image"])?.ext, "jpg");
  assert.equal(detectMediaSignature(avif, ["image"])?.ext, "avif");
  assert.equal(detectMediaSignature(avif, ["video"]), null);
  assert.equal(detectMediaSignature(mp4, ["video"])?.ext, "mp4");
  assert.equal(detectMediaSignature(mp4, ["image"]), null);
  assert.equal(detectMediaSignature(webm, ["video"])?.ext, "webm");
  assert.equal(detectMediaSignature(spoofed, ["image", "video"]), null);
});

test("Hero schema rejects missing video, mismatched secondary CTA, and unsafe links", () => {
  const missingVideo = heroInput.safeParse({
    ...DEFAULT_HERO_CONFIG,
    desktopMediaType: "video",
    desktopVideoKey: undefined,
  });
  assert.equal(missingVideo.success, false);

  const partialSecondary = heroInput.safeParse({
    ...DEFAULT_HERO_CONFIG,
    secondaryCtaLabel: "Contact",
    secondaryCtaHref: undefined,
  });
  assert.equal(partialSecondary.success, false);

  const unsafeHref = heroInput.safeParse({
    ...DEFAULT_HERO_CONFIG,
    primaryCtaHref: "javascript:alert(1)",
  });
  assert.equal(unsafeHref.success, false);
});

test("Hero persistence preserves featured products, collection order, and promo sections", async () => {
  let savedHomepage: HomepageConfig | null = null;
  let invalidated = false;

  const existing: HomepageConfig = {
    ...DEFAULT_HOMEPAGE_CONFIG,
    featuredProductIds: ["prd_123abc"],
    collectionOrder: ["laddus", "sweets-chikkis"],
    promoSections: [
      { id: "festive-1", title: "Festive Box", text: "Limited edition", visible: true, order: 0 },
    ],
  };

  const outcome = await saveHeroWithDeps(
    {
      etag: "hp-1",
      data: {
        ...DEFAULT_HERO_CONFIG,
        enabled: false,
        headingLine1: "Updated Title",
        desktopImageKey: "media/homepage/2026/12/hero.jpg",
      },
    },
    {
      requireSession: async () => ({ sub: "admin-1" }),
      readHomepage: async () => ({ data: existing, etag: "hp-1" }),
      writeHomepage: async (doc) => {
        savedHomepage = doc;
      },
      verifyMedia: async () => true,
      invalidate: () => {
        invalidated = true;
      },
    },
    (e) => ({ ok: false, message: String(e) }),
  );

  assert.equal(outcome.saved, true);
  assert.equal(invalidated, true);
  assert.ok(savedHomepage);
  const written = savedHomepage as HomepageConfig;
  assert.deepEqual(written.featuredProductIds, ["prd_123abc"]);
  assert.deepEqual(written.collectionOrder, ["laddus", "sweets-chikkis"]);
  assert.equal(written.promoSections.length, 1);
  const resolved = resolveHeroConfig(written.hero);
  assert.equal(resolved.enabled, false);
  assert.equal(resolved.headingLine1, "Updated Title");
});
