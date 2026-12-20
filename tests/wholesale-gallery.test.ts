import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { ProductGallerySection } from "@/components/wholesale/ProductGallerySection";
import { wholesaleGallery } from "@/content/wholesale-gallery";
import { cardDistance, cardKeyframes, cardOffset, cardScale } from "@/lib/gallery-carousel";

const publicDir = path.resolve(import.meta.dirname, "..", "public");
const { photos } = wholesaleGallery;

test("gallery uses 14 different product photos and every file exists", () => {
  assert.equal(photos.length, 14);
  const hashes = photos.map((p) => createHash("sha1").update(readFileSync(path.join(publicDir, p.src))).digest("hex"));
  assert.equal(new Set(hashes).size, 14);
  assert.equal(new Set(photos.map((p) => p.alt)).size, 14);
  assert.equal(readdirSync(path.join(publicDir, "images/wholesale/gallery")).length, 14);
});

test("section renders the copy, each photo once, and labelled controls", () => {
  const html = renderToStaticMarkup(createElement(ProductGallerySection));
  assert.match(html, /Our Products &amp; Distribution Range/);
  assert.match(html, /crafted with care to bring traditional flavours to every customer\./);
  for (const photo of photos) assert.equal(html.split(`src="${photo.src}"`).length - 1, 1, photo.src);
  assert.equal(html.match(/loading="lazy"/g)?.length, 14);
  assert.match(html, /aria-label="Previous product"/);
  assert.match(html, /aria-label="Next product"/);
  assert.doesNotMatch(html, /₹|Add to Cart/i);
});

test("loop wraps far outside the frame and cards never overlap", () => {
  assert.equal(cardDistance(0, 0, 14), 0);
  assert.equal(cardDistance(13, 0, 14), -1);
  assert.equal(cardDistance(0, 13.5, 14), 0.5);
  assert.equal(cardDistance(7, 0, 14), -7);
  // Widest frame relative to a card is 100/15.5 card widths; the wrap point must be beyond its edge.
  assert.ok(cardOffset(7) - cardScale(7) / 2 > 100 / 15.5 / 2);
  for (let d = -7; d < 7; d += 0.25) {
    const gap = cardOffset(d + 1) - cardOffset(d) - (cardScale(d) + cardScale(d + 1)) / 2;
    assert.ok(gap > 0, `overlap at ${d}`);
  }
  assert.equal(cardKeyframes(14).length, 57);
});
