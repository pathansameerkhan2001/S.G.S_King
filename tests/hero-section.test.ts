import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { HeroPicture } from "@/components/home/hero/HeroPicture";
import { HeroSlider } from "@/components/home/hero/HeroSlider";
import { detectMediaSignature } from "@/lib/admin/media-validation";
import {
  heroSlideInput,
  heroSliderInput,
  type HeroSliderConfig,
  type HomepageConfig,
} from "@/lib/admin/schemas";
import { saveHeroSliderWithDeps } from "@/lib/server/cms-service";
import {
  DEFAULT_HERO_SLIDER_CONFIG,
  DEFAULT_HOMEPAGE_CONFIG,
  resolveHeroSliderConfig,
  resolveStorefrontHeroSlides,
} from "@/lib/storefront/cms";

test("Hero slider defaults safely to fallback image and ignores legacy text hero", () => {
  const def = resolveHeroSliderConfig(null);
  assert.equal(def.enabled, true);
  assert.equal(def.autoplaySeconds, 5);
  assert.equal(def.slides.length, 0);

  // Even when old homepage.hero exists, heroSlider remains the sole authoritative source
  const withLegacy: HomepageConfig = {
    ...DEFAULT_HOMEPAGE_CONFIG,
    hero: {
      eyebrow: "Premium Dry Fruits & Nuts",
      heading: "Nature's Goodness",
      subheading: "Legacy copy",
      ctaLabel: "Explore",
      ctaHref: "/shop",
      imageKey: "media/homepage/2026/11/legacy-old.jpg",
    },
    heroSlider: undefined,
  };
  const resolved = resolveHeroSliderConfig(withLegacy);
  assert.equal(resolved.slides.length, 0);

  const fallbackSlides = resolveStorefrontHeroSlides(resolved);
  assert.equal(fallbackSlides.length, 1);
  assert.equal(fallbackSlides[0]?.isFallback, true);
  assert.equal(fallbackSlides[0]?.desktopSrc, "/images/hero/hero-dry-fruits.jpg");
  assert.equal(fallbackSlides[0]?.mobileSrc, "/images/hero/hero-dry-fruits.jpg");
});

test("Hero slider filters unpublished/disabled slides, preserves Admin order, and maps desktop/mobile S3 images", () => {
  const slider: HeroSliderConfig = {
    enabled: true,
    autoplaySeconds: 5,
    transitionStyle: "slide",
    slides: [
      {
        id: "s-second",
        desktopImageKey: "media/homepage/2026/12/slide-b-desk.webp",
        mobileImageKey: undefined,
        enabled: true,
        published: true,
        displayOrder: 2,
      },
      {
        id: "s-draft",
        desktopImageKey: "media/homepage/2026/12/slide-draft.jpg",
        mobileImageKey: undefined,
        enabled: true,
        published: false,
        displayOrder: 0,
      },
      {
        id: "s-disabled",
        desktopImageKey: "media/homepage/2026/12/slide-disabled.jpg",
        mobileImageKey: undefined,
        enabled: false,
        published: true,
        displayOrder: 1,
      },
      {
        id: "s-first",
        desktopImageKey: "media/homepage/2026/12/slide-a-desk.jpg",
        mobileImageKey: "media/homepage/2026/12/slide-a-mob.jpg",
        enabled: true,
        published: true,
        displayOrder: 1,
      },
    ],
  };

  const resolved = resolveStorefrontHeroSlides(slider);
  assert.equal(resolved.length, 2);
  assert.equal(resolved[0]?.id, "s-first");
  assert.equal(resolved[0]?.desktopSrc, "/api/media/homepage/2026/12/slide-a-desk.jpg");
  assert.equal(resolved[0]?.mobileSrc, "/api/media/homepage/2026/12/slide-a-mob.jpg");
  assert.equal(resolved[1]?.id, "s-second");
  assert.equal(resolved[1]?.desktopSrc, "/api/media/homepage/2026/12/slide-b-desk.webp");
  // Mobile falls back to desktop when no separate mobile image is set
  assert.equal(resolved[1]?.mobileSrc, "/api/media/homepage/2026/12/slide-b-desk.webp");
});

test("HeroSlider renders image-only carousel markup with no hero headings, copy, or CTAs", () => {
  const slides = resolveStorefrontHeroSlides({
    enabled: true,
    autoplaySeconds: 5,
    transitionStyle: "fade",
    slides: [
      {
        id: "s1",
        desktopImageKey: "media/homepage/2026/12/banner-1-d.jpg",
        mobileImageKey: "media/homepage/2026/12/banner-1-m.jpg",
        enabled: true,
        published: true,
        displayOrder: 0,
      },
      {
        id: "s2",
        desktopImageKey: "media/homepage/2026/12/banner-2-d.webp",
        mobileImageKey: undefined,
        enabled: true,
        published: true,
        displayOrder: 1,
      },
    ],
  });

  const html = renderToStaticMarkup(
    React.createElement(HeroSlider, { slides, autoplaySeconds: 5, transitionStyle: "fade" }),
  );

  // Confirm removed text/CTA content does not exist
  assert.doesNotMatch(html, /Premium Dry Fruits &amp; Nuts|Premium Dry Fruits & Nuts/);
  assert.doesNotMatch(html, /Nature’s Goodness|Nature's Goodness/);
  assert.doesNotMatch(html, /from Rayalaseema/);
  assert.doesNotMatch(html, /Explore Dry Fruits/);
  assert.doesNotMatch(html, /<h1[\s>]/);
  assert.doesNotMatch(html, /href="\/shop"/);

  // Confirm multi-slide art direction + controls render
  assert.match(html, /<picture/);
  assert.match(html, /url=%2Fapi%2Fmedia%2Fhomepage%2F2026%2F12%2Fbanner-1-d\.jpg/); // served via the image optimizer
  assert.match(html, /url=%2Fapi%2Fmedia%2Fhomepage%2F2026%2F12%2Fbanner-1-m\.jpg/); // served via the image optimizer
  // Hidden slides are not in the server HTML: they mount after the page has loaded,
  // so they never compete with the LCP image. Their images are optimized too.
  assert.doesNotMatch(html, /banner-2-d\.webp/);
  const secondSlide = renderToStaticMarkup(
    React.createElement(HeroPicture, { desktopSrc: slides[1]!.desktopSrc, mobileSrc: slides[1]!.mobileSrc, alt: slides[1]!.alt }),
  );
  assert.match(secondSlide, /url=%2Fapi%2Fmedia%2Fhomepage%2F2026%2F12%2Fbanner-2-d\.webp/); // served via the image optimizer
  assert.match(secondSlide, /loading="lazy"/);
  assert.match(html, /aria-label="Previous slide"/);
  assert.match(html, /aria-label="Next slide"/);
  assert.match(html, /aria-label="Slide 1 of 2"/);
  assert.match(html, /aria-label="Slide 2 of 2"/);

  // Single slide hides arrows and pagination dots
  const singleHtml = renderToStaticMarkup(
    React.createElement(HeroSlider, { slides: [slides[0]!], autoplaySeconds: 5, transitionStyle: "fade" }),
  );
  assert.doesNotMatch(singleHtml, /aria-label="Previous slide"/);
  assert.doesNotMatch(singleHtml, /Slide pagination/);
});

test("Hero slide validation rejects missing images and unsafe/video keys", () => {
  const emptySlide = heroSlideInput.safeParse({
    id: "slide-empty",
    desktopImageKey: undefined,
    mobileImageKey: undefined,
  });
  assert.equal(emptySlide.success, false);

  const videoInSlide = heroSlideInput.safeParse({
    id: "slide-vid",
    desktopImageKey: "media/homepage/2026/12/clip.mp4",
  });
  assert.equal(videoInSlide.success, false);

  const badInterval = heroSliderInput.safeParse({
    ...DEFAULT_HERO_SLIDER_CONFIG,
    autoplaySeconds: 1,
  });
  assert.equal(badInterval.success, false);
});

test("Magic-byte media signature validation distinguishes allowed image formats from videos and executables", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const avif = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66]);
  const mp4 = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
  const spoofed = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00]);

  assert.equal(detectMediaSignature(jpeg, ["image"])?.ext, "jpg");
  assert.equal(detectMediaSignature(avif, ["image"])?.ext, "avif");
  assert.equal(detectMediaSignature(mp4, ["image"]), null);
  assert.equal(detectMediaSignature(spoofed, ["image"]), null);
});

test("Hero slider persistence normalizes slide order and preserves other homepage sections", async () => {
  let savedHomepage: HomepageConfig | null = null;
  let invalidated = false;

  const existing: HomepageConfig = {
    ...DEFAULT_HOMEPAGE_CONFIG,
    featuredProductIds: ["prd_123abc"],
    collectionOrder: ["traditional-laddus", "sweets-chikkis"],
    promoSections: [
      { id: "festive-1", title: "Festive Box", text: "Limited edition", visible: true, order: 0 },
    ],
  };

  const outcome = await saveHeroSliderWithDeps(
    {
      etag: "hp-1",
      data: {
        enabled: true,
        autoplaySeconds: 6,
        transitionStyle: "slide",
        slides: [
          {
            id: "slide-2",
            desktopImageKey: "media/homepage/2026/12/second.jpg",
            enabled: true,
            published: true,
            displayOrder: 5,
          },
          {
            id: "slide-1",
            desktopImageKey: "media/homepage/2026/12/first.jpg",
            mobileImageKey: "media/homepage/2026/12/first-mob.png",
            enabled: true,
            published: false,
            displayOrder: 0,
          },
        ],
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
  assert.deepEqual(written.collectionOrder, ["traditional-laddus", "sweets-chikkis"]);
  assert.equal(written.promoSections.length, 1);

  const slider = resolveHeroSliderConfig(written);
  assert.equal(slider.autoplaySeconds, 6);
  assert.equal(slider.transitionStyle, "slide");
  assert.equal(slider.slides.length, 2);
  assert.equal(slider.slides[0]?.id, "slide-2");
  assert.equal(slider.slides[0]?.displayOrder, 0);
  assert.equal(slider.slides[1]?.id, "slide-1");
  assert.equal(slider.slides[1]?.displayOrder, 1);

  // Only published slide appears on storefront
  const liveSlides = resolveStorefrontHeroSlides(slider);
  assert.equal(liveSlides.length, 1);
  assert.equal(liveSlides[0]?.id, "slide-2");
});

test("Hero slider serves optimized responsive images (not the original files), only the first slide in the initial HTML, eager", () => {
  const html = renderToStaticMarkup(
    React.createElement(HeroSlider, {
      slides: [
        { id: "a", desktopSrc: "/api/media/homepage/2026/12/a-desk.png", mobileSrc: "/api/media/homepage/2026/12/a-mob.png", alt: "A", isFallback: false },
        { id: "b", desktopSrc: "/api/media/homepage/2026/12/b-desk.png", mobileSrc: "/api/media/homepage/2026/12/b-desk.png", alt: "B", isFallback: false },
      ] as never,
    }),
  );
  assert.match(html, /srcSet="\/_next\/image\?url=%2Fapi%2Fmedia%2Fhomepage%2F2026%2F12%2Fa-desk\.png&amp;w=640/);
  assert.doesNotMatch(html, /srcSet="\/api\/media\//, "no raw originals in srcset");
  const imgs = html.match(/<img[^>]*>/g) ?? [];
  assert.equal(imgs.length, 1, "hidden slides are mounted after page load, not downloaded with the LCP image");
  assert.match(imgs[0], /loading="eager"/);
  assert.match(imgs[0], /fetchPriority="high"/i);
  assert.doesNotMatch(html, /b-desk\.png/);
  // Both slides' controls are still rendered for the carousel.
  assert.match(html, /aria-label="Slide 2 of 2"/);
});
