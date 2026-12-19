import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CategoryPhotoHero } from "@/components/catalog/CategoryPhotoHero";
import { getCategoryHero, type CategoryHeroContent } from "@/content/category-heroes";
import { HONEY_CATEGORY_SLUG } from "@/content/honey";
import { INSTANT_MIXES_CATEGORY_SLUG } from "@/content/instant-mixes-hero";
import { LADDUS_CATEGORY_SLUG } from "@/content/laddus";
import { MASALAS_CATEGORY_SLUG } from "@/content/masalas-hero";
import { MILLET_CATEGORY_SLUG } from "@/content/millet-hero";
import { ROASTED_NUTS_CATEGORY_SLUG } from "@/content/roasted-nuts-hero";
import { SWEETS_CATEGORY_SLUG } from "@/content/sweets-hero";
import { TEA_CATEGORY_SLUG } from "@/content/tea-hero";
import { WHOLESALE_CATEGORY_SLUG } from "@/content/wholesale";

const ALL_SLUGS = [
  WHOLESALE_CATEGORY_SLUG,
  LADDUS_CATEGORY_SLUG,
  HONEY_CATEGORY_SLUG,
  SWEETS_CATEGORY_SLUG,
  ROASTED_NUTS_CATEGORY_SLUG,
  MILLET_CATEGORY_SLUG,
  INSTANT_MIXES_CATEGORY_SLUG,
  MASALAS_CATEGORY_SLUG,
  TEA_CATEGORY_SLUG,
];
const publicDir = path.resolve(import.meta.dirname, "..", "public");
const render = (hero: CategoryHeroContent) => renderToStaticMarkup(createElement(CategoryPhotoHero, { hero }));

/** Reads a baseline/progressive JPEG's pixel size from its SOF marker. */
function jpegSize(file: string) {
  const buf = readFileSync(file);
  let i = 2;
  while (i < buf.length) {
    const marker = buf[i + 1];
    const length = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + length;
  }
  throw new Error(`No SOF marker in ${file}`);
}

test("Traditional Laddus: category has a dedicated photo hero with the approved copy", () => {
  const hero = getCategoryHero(LADDUS_CATEGORY_SLUG);
  assert.ok(hero);
  assert.equal(hero.eyebrow, "Rayalaseema Special");
  assert.equal(hero.title, "Traditional Laddus");
  assert.equal(
    hero.description,
    "Authentic, wholesome laddus made with traditional recipes, pure ingredients and the rich taste of Rayalaseema.",
  );

  const html = render(hero);
  assert.match(html, /<h1[^>]*id="page-title"[^>]*>Traditional Laddus<\/h1>/);
  assert.match(html, /Rayalaseema Special/);
  assert.match(html, /rich taste of Rayalaseema\./);
});

test("Honey & Honey Blends: category has a dedicated photo hero with the approved copy and images", () => {
  const hero = getCategoryHero(HONEY_CATEGORY_SLUG);
  assert.ok(hero);
  assert.equal(HONEY_CATEGORY_SLUG, "honey-blends");
  assert.equal(hero.eyebrow, "Rayalaseema Special");
  assert.equal(hero.title, "Honey & Honey Blends");
  assert.equal(
    hero.description,
    "Pure, natural honey and flavorful honey blends crafted for everyday wellness, energy and a healthier lifestyle.",
  );

  const html = render(hero);
  assert.match(html, /<h1[^>]*id="page-title"[^>]*>Honey &amp; Honey Blends<\/h1>/);
  assert.match(html, /healthier lifestyle\./);
  assert.equal(html.match(/<img/g)?.length, 1);
  assert.match(html, /<source media="\(min-width: 1280px\)" srcSet="[^"]*honey-hero-desktop\.jpg/);
  assert.match(html, /<img[^>]*srcSet="[^"]*honey-hero-mobile\.jpg/);
});

test("Honey hero lifts and narrows its desktop text; other heroes keep the default layout", () => {
  const honey = render(getCategoryHero(HONEY_CATEGORY_SLUG)!);
  assert.match(honey, /xl:items-start xl:pb-0 xl:pt-\[5vw\]/);
  assert.match(honey, /style="--hero-text-max:27vw"/);
  assert.match(honey, /object-position:75% center/);

  for (const slug of [WHOLESALE_CATEGORY_SLUG, LADDUS_CATEGORY_SLUG]) {
    const html = render(getCategoryHero(slug)!);
    assert.match(html, /xl:items-center xl:py-0/, slug);
    assert.doesNotMatch(html, /style="--hero-text-max/, slug);
  }
});

test("Sweets & Chikkis: category has a dedicated photo hero with the approved copy, images and layout", () => {
  const hero = getCategoryHero(SWEETS_CATEGORY_SLUG);
  assert.ok(hero);
  assert.equal(SWEETS_CATEGORY_SLUG, "sweets-chikkis");
  assert.equal(hero.eyebrow, "Rayalaseema Special");
  assert.equal(hero.title, "Sweets & Chikkis");
  assert.equal(
    hero.description,
    "A delightful range of traditional sweets and crunchy chikkis made with natural ingredients and authentic Rayalaseema recipes.",
  );

  const html = render(hero);
  assert.match(html, /<h1[^>]*id="page-title"[^>]*>Sweets &amp; Chikkis<\/h1>/);
  assert.match(html, /authentic Rayalaseema recipes\./);
  assert.equal(html.match(/<img/g)?.length, 1);
  assert.match(html, /<source media="\(min-width: 1280px\)" srcSet="[^"]*sweets-hero-desktop\.jpg/);
  assert.match(html, /<img[^>]*srcSet="[^"]*sweets-hero-mobile\.jpg/);
  assert.match(html, /xl:items-start xl:pb-0 xl:pt-\[5vw\]/);
  assert.match(html, /style="--hero-text-max:22vw"/);
  assert.match(html, /object-position:85% center/);
});

test("Roasted Nuts & Snacks: category has a dedicated photo hero with the approved copy, images and layout", () => {
  const hero = getCategoryHero(ROASTED_NUTS_CATEGORY_SLUG);
  assert.ok(hero);
  assert.equal(ROASTED_NUTS_CATEGORY_SLUG, "roasted-nuts-snacks");
  assert.equal(hero.eyebrow, "Rayalaseema Special");
  assert.equal(hero.title, "Roasted Nuts & Snacks");
  assert.equal(
    hero.description,
    "A wholesome selection of roasted nuts and savory snacks, perfectly crafted for a tasty, nutritious and anytime treat.",
  );

  const html = render(hero);
  assert.match(html, /<h1[^>]*id="page-title"[^>]*>Roasted Nuts &amp; Snacks<\/h1>/);
  assert.match(html, /nutritious and anytime treat\./);
  assert.equal(html.match(/<img/g)?.length, 1);
  assert.match(html, /<source media="\(min-width: 1280px\)" srcSet="[^"]*nuts-hero-desktop\.jpg/);
  assert.match(html, /<img[^>]*srcSet="[^"]*nuts-hero-mobile\.jpg/);
  assert.match(html, /xl:items-start xl:pb-0 xl:pt-\[5vw\]/);
  assert.match(html, /style="--hero-text-max:25vw"/);
  assert.match(html, /object-position:85% center/);
});

test("Millet & Nutrition Powders: category has a dedicated photo hero with the approved copy, images and layout", () => {
  const hero = getCategoryHero(MILLET_CATEGORY_SLUG);
  assert.ok(hero);
  assert.equal(MILLET_CATEGORY_SLUG, "millet-nutrition-powders");
  assert.equal(hero.eyebrow, "Rayalaseema Special");
  assert.equal(hero.title, "Millet & Nutrition Powders");
  assert.equal(
    hero.description,
    "Wholesome millet-based powders and nutrition blends, rich in natural goodness for better energy, immunity and overall well-being.",
  );

  const html = render(hero);
  assert.match(html, /<h1[^>]*id="page-title"[^>]*>Millet &amp; Nutrition Powders<\/h1>/);
  assert.match(html, /immunity and overall well-being\./);
  assert.equal(html.match(/<img/g)?.length, 1);
  assert.match(html, /<source media="\(min-width: 1280px\)" srcSet="[^"]*millet-hero-desktop\.jpg/);
  assert.match(html, /<img[^>]*srcSet="[^"]*millet-hero-mobile\.jpg/);
  assert.match(html, /xl:items-start xl:pb-0 xl:pt-\[5vw\]/);
  assert.match(html, /style="--hero-text-max:23vw"/);
  assert.match(html, /object-position:85% center/);
});

test("Instant Food Mixes: category has a dedicated photo hero with the approved copy, images and layout", () => {
  const hero = getCategoryHero(INSTANT_MIXES_CATEGORY_SLUG);
  assert.ok(hero);
  assert.equal(INSTANT_MIXES_CATEGORY_SLUG, "instant-food-mixes");
  assert.equal(hero.eyebrow, "Rayalaseema Special");
  assert.equal(hero.title, "Instant Food Mixes");
  assert.equal(
    hero.description,
    "Convenient and tasty food mixes for traditional favorites, bringing homemade flavor to your table in just minutes.",
  );

  const html = render(hero);
  assert.match(html, /<h1[^>]*id="page-title"[^>]*>Instant Food Mixes<\/h1>/);
  assert.match(html, /to your table in just minutes\./);
  assert.equal(html.match(/<img/g)?.length, 1);
  assert.match(html, /<source media="\(min-width: 1280px\)" srcSet="[^"]*instant-hero-desktop\.jpg/);
  assert.match(html, /<img[^>]*srcSet="[^"]*instant-hero-mobile\.jpg/);
  assert.match(html, /xl:items-start xl:pb-0 xl:pt-\[5vw\]/);
  assert.match(html, /style="--hero-text-max:21vw"/);
  assert.match(html, /object-position:85% center/);
});

test("Masalas & Spices: category has a dedicated photo hero with the approved copy, images and layout", () => {
  const hero = getCategoryHero(MASALAS_CATEGORY_SLUG);
  assert.ok(hero);
  assert.equal(MASALAS_CATEGORY_SLUG, "masalas-spices");
  assert.equal(hero.eyebrow, "Rayalaseema Special");
  assert.equal(hero.title, "Masalas & Spices");
  assert.equal(
    hero.description,
    "Aromatic and authentic spice blends and masalas, crafted with handpicked ingredients to add rich flavor and true Rayalaseema taste to your dishes.",
  );

  const html = render(hero);
  assert.match(html, /<h1[^>]*id="page-title"[^>]*>Masalas &amp; Spices<\/h1>/);
  assert.match(html, /true Rayalaseema taste to your dishes\./);
  assert.equal(html.match(/<img/g)?.length, 1);
  assert.match(html, /<source media="\(min-width: 1280px\)" srcSet="[^"]*masalas-hero-desktop\.jpg/);
  assert.match(html, /<img[^>]*srcSet="[^"]*masalas-hero-mobile\.jpg/);
  assert.match(html, /xl:items-start xl:pb-0 xl:pt-\[5vw\]/);
  assert.match(html, /style="--hero-text-max:21vw"/);
  assert.match(html, /object-position:85% center/);
});

test("Tea & Chai Blends: category has a dedicated photo hero with the approved copy, images and layout", () => {
  const hero = getCategoryHero(TEA_CATEGORY_SLUG);
  assert.ok(hero);
  assert.equal(TEA_CATEGORY_SLUG, "tea-chai-blends");
  assert.equal(hero.eyebrow, "Rayalaseema Special");
  assert.equal(hero.title, "Tea & Chai Blends");
  assert.equal(
    hero.description,
    "Aromatic and refreshing tea and chai blends, crafted with premium leaves and natural spices for a rich and authentic experience.",
  );

  const html = render(hero);
  assert.match(html, /<h1[^>]*id="page-title"[^>]*>Tea &amp; Chai Blends<\/h1>/);
  assert.match(html, /for a rich and authentic experience\./);
  assert.equal(html.match(/<img/g)?.length, 1);
  assert.match(html, /<source media="\(min-width: 1280px\)" srcSet="[^"]*tea-hero-desktop\.jpg/);
  assert.match(html, /<img[^>]*srcSet="[^"]*tea-hero-mobile\.jpg/);
  assert.match(html, /xl:items-start xl:pb-0 xl:pt-\[5vw\]/);
  assert.match(html, /style="--hero-text-max:19vw"/);
  assert.match(html, /object-position:right center/);
});

test("Category photo heroes render no buttons or CTA links", () => {
  for (const slug of ALL_SLUGS) {
    const html = render(getCategoryHero(slug)!);
    assert.doesNotMatch(html, /<a[\s>]/, `${slug} hero must not contain links`);
    assert.doesNotMatch(html, /<button[\s>]/, `${slug} hero must not contain buttons`);
  }
});

test("Laddus hero serves one responsive picture: desktop scene from xl, mobile crop below", () => {
  const html = render(getCategoryHero(LADDUS_CATEGORY_SLUG)!);
  assert.equal(html.match(/<img/g)?.length, 1);
  assert.match(html, /<source media="\(min-width: 1280px\)" srcSet="[^"]*laddus-hero-desktop\.jpg/);
  assert.match(html, /<img[^>]*srcSet="[^"]*laddus-hero-mobile\.jpg/);
  assert.match(html, /fetchPriority="high"/);
  assert.match(html, /object-position:right center/);
});

test("Photo hero image files exist with the dimensions declared in content", () => {
  for (const slug of ALL_SLUGS) {
    const { image } = getCategoryHero(slug)!;
    for (const file of [image.desktop, image.mobile]) {
      const size = jpegSize(path.join(publicDir, file.src));
      assert.deepEqual(size, { width: file.width, height: file.height }, file.src);
    }
  }
});

test("Categories without a configured photo hero (e.g. new admin categories) keep the standard page hero", () => {
  assert.equal(getCategoryHero("new-admin-category"), undefined);
  assert.equal(getCategoryHero("toString"), undefined);
});
