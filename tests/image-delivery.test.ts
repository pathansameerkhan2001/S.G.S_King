import assert from "node:assert/strict";
import test from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CatalogGrid } from "@/components/catalog/CatalogGrid";
import type { CatalogItem } from "@/lib/catalog";

import nextConfig from "../next.config";
import { pageImageUrls, pickUrls, sizeFor } from "../scripts/warm-images.mjs";

const widths = [...(nextConfig.images?.imageSizes ?? []), ...(nextConfig.images?.deviceSizes ?? [])];

test("the optimizer keeps the widths Admin previews ask for, and a short list overall", () => {
  for (const w of [256, 384, 640, 1080]) assert.ok(widths.includes(w), `${w} is used by mediaPreviewUrl`);
  assert.ok(widths.length <= 12, "each extra width is one more file generated on demand");
  assert.deepEqual(widths, [...widths].sort((a, b) => a - b));
});

test("sizes are evaluated like a browser does", () => {
  const sizes = "(min-width: 1280px) 290px, (min-width: 1024px) calc(30vw - 32px), (min-width: 360px) calc(50vw - 48px), calc(100vw - 56px)";
  assert.equal(sizeFor(sizes, 1440), 290);
  assert.equal(sizeFor(sizes, 1100), 298);
  assert.equal(sizeFor(sizes, 390), 147);
  assert.equal(sizeFor(sizes, 320), 264);
  assert.equal(sizeFor("100vw", 390), 390);
});

test("warming picks the files real devices choose", () => {
  const srcSet = [384, 480, 640, 1080].map((w) => `/_next/image?url=a&w=${w} ${w}w`).join(", ");
  assert.deepEqual(pickUrls(srcSet, "147px", [390, 3]).map((u: string) => u.split("w=")[1]), ["480"]);
  assert.deepEqual(pickUrls(srcSet, "50px", [390, 1]).map((u: string) => u.split("w=")[1]), ["384"]);
  assert.deepEqual(pickUrls(srcSet, "100vw", [1920, 2]).map((u: string) => u.split("w=")[1]), ["1080"]);
  const html = `<source media="x" srcSet="/_next/image?url=b&amp;w=640&amp;q=75 640w" sizes="100vw"/><img src="/logo.svg"/>`;
  assert.deepEqual([...pageImageUrls(html)], ["/_next/image?url=b&w=640&q=75"]);
});

test("only the leading shop cards load eagerly; the rest stay lazy", () => {
  const items = Array.from({ length: 5 }, (_, i) => ({
    key: `product:p${i}`,
    kind: "product",
    slug: `p${i}`,
    name: `P${i}`,
    href: `/products/p${i}`,
    images: [{ src: `/api/media/products/2026/12/p${i}.png`, alt: "" }],
    variants: [{ id: "v", label: "250 g", price: 100 }],
    availability: "in_stock",
  })) as unknown as CatalogItem[];
  const imgs = (html: string) => html.match(/<img[^>]*>/g) ?? [];
  const eager = imgs(renderToStaticMarkup(createElement(CatalogGrid, { items, eagerCount: 2 })));
  assert.deepEqual(eager.map((t) => /loading="eager"/.test(t)), [true, true, false, false, false]);
  assert.ok(imgs(renderToStaticMarkup(createElement(CatalogGrid, { items }))).every((t) => /loading="lazy"/.test(t)));
});
