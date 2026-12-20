import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { TestimonialsView } from "@/components/home/testimonials/TestimonialsView";
import type { Review } from "@/lib/admin/schemas";
import { publishedTestimonials } from "@/lib/storefront/reviews";

const review = (id: string, over: Partial<Review> = {}): Review => ({
  id,
  customerName: `Customer ${id}`,
  location: undefined,
  text: `Text of ${id}`,
  rating: 5,
  imageKey: `media/reviews/2026/12/${id}.jpg`,
  orderId: undefined,
  approved: true,
  visible: true,
  displayOrder: 100,
  verifiedPurchase: false,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  ...over,
});
const render = (reviews: Review[]) =>
  renderToStaticMarkup(createElement(TestimonialsView, { testimonials: publishedTestimonials(reviews) }));

test("only approved and visible reviews are published", () => {
  const out = publishedTestimonials([
    review("a"),
    review("b", { approved: false }),
    review("c", { visible: false }),
    review("d", { approved: false, visible: false }),
  ]);
  assert.deepEqual(out.map((t) => t.id), ["a"]);
});

test("reviews follow display order, newest first when equal", () => {
  const out = publishedTestimonials([
    review("old"),
    review("new", { createdAt: "2026-12-10T00:00:00.000Z" }),
    review("first", { displayOrder: 1 }),
  ]);
  assert.deepEqual(out.map((t) => t.id), ["first", "new", "old"]);
});

test("the linked order ID never reaches the browser", () => {
  const [out] = publishedTestimonials([review("a", { orderId: "SGS-SECRET-1", verifiedPurchase: true })]);
  assert.equal(out.verified, true);
  assert.doesNotMatch(JSON.stringify(out), /SGS-SECRET-1/);
});

test("each card shows its own uploaded image through the media route", () => {
  const cards = render([review("a"), review("b")]).split("<article").slice(1);
  assert.equal(cards.length, 2);
  for (const [i, id] of ["a", "b"].entries()) {
    assert.match(cards[i], new RegExp(`src="/api/media/reviews/2026/12/${id}\\.jpg"`));
    assert.match(cards[i], new RegExp(`Text of ${id}`));
  }
});

test("a review without an image gets a decorative fallback, never placeholder text", () => {
  const html = render([review("a", { imageKey: undefined })]);
  assert.doesNotMatch(html, /<img/);
  assert.doesNotMatch(html, /Customer review image|Sample review/i);
  assert.match(html, /Text of a/);
});

test("the section is hidden when nothing is published", () => {
  assert.equal(render([]), "");
  assert.equal(render([review("a", { visible: false })]), "");
});

test("saving or deleting a review refreshes the homepage cache", () => {
  const root = path.resolve(import.meta.dirname, "..", "src");
  const actions = readFileSync(path.join(root, "app/admin/(panel)/content-actions.ts"), "utf8");
  assert.match(actions, /function refreshReviews\(\) \{\s*updateTag\("reviews"\);\s*revalidatePath\("\/"\);/);
  assert.equal(actions.match(/^ {2}refreshReviews\(\);/gm)?.length, 2);
  assert.match(readFileSync(path.join(root, "lib/server/storefront-config.ts"), "utf8"), /cacheTag\("reviews"\)/);
});
