import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { createElement, type ComponentType, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { Reveal } from "@/components/heritage/Reveal";
import { RevealDivider } from "@/components/heritage/RevealDivider";
import { TestimonialsView } from "@/components/home/testimonials/TestimonialsView";

import nextConfig from "../next.config";

// Reveal requires children; createElement passes them as an argument (react/no-children-prop).
const RevealEl = Reveal as ComponentType<{ delay?: number; as?: "div" | "li"; children?: ReactNode }>;

const storeDir = path.resolve(import.meta.dirname, "..", "src", "app", "(store)");

test("Prerendered storefront routes have no route-level loading.tsx (it held the whole page, hero included, behind a skeleton)", () => {
  // A loading.tsx wraps the entire page in a Suspense boundary. On a first visit React
  // streams that (large) boundary after the shell and reveals it late, so the hero and
  // LCP waited on the skeleton. These pages are fully prerendered (generateStaticParams
  // or no runtime data); the parts that read the URL keep their own inner <Suspense>.
  for (const route of ["shop", "search", "categories/[slug]", "products/[slug]", "combos/[slug]"]) {
    assert.equal(existsSync(path.join(storeDir, route, "loading.tsx")), false, `${route}/loading.tsx should not exist`);
  }
  // Same for a page-level <Suspense> around the whole page: it also made the footer jump (CLS).
  for (const route of ["categories/[slug]", "products/[slug]", "combos/[slug]"]) {
    const source = readFileSync(path.join(storeDir, route, "page.tsx"), "utf8");
    assert.doesNotMatch(source, /import \{[^}]*\bSuspense\b[^}]*\} from "react"/, `${route}/page.tsx should not wrap the page in <Suspense>`);
    assert.match(source, /export function generateStaticParams/, `${route} is prerendered from generateStaticParams`);
  }
});

test("Scroll-reveal sections are visible in the server HTML (never hidden until JavaScript runs)", () => {
  const html = [
    renderToStaticMarkup(
      createElement(TestimonialsView, {
        testimonials: [{ id: "rev_1", customerName: "Test", reviewText: "Good", reviewImage: null, rating: 5, verified: false }],
      }),
    ),
    renderToStaticMarkup(createElement(RevealDivider)),
    renderToStaticMarkup(createElement(RevealEl, { delay: 0.1 }, "About us")),
    renderToStaticMarkup(createElement(RevealEl, { as: "li" }, "Value")),
  ].join("\n");
  assert.doesNotMatch(html, /opacity:\s*0[;"]/);
  assert.doesNotMatch(html, /scaleX\(0\)/);
  assert.doesNotMatch(html, /data-reveal-state/, "elements are only armed client-side, below the fold");
  assert.match(html, /data-reveal="up"/);
  assert.match(html, /data-reveal="line"/);
  assert.match(html, /<li data-reveal="up"[^>]*>Value<\/li>/);
});

test("Public /images files are browser-cacheable (optimized variants inherit the upstream header)", async () => {
  const rules = (await nextConfig.headers?.()) ?? [];
  const images = rules.find((r) => r.source === "/images/:path*");
  assert.ok(images, "a headers() rule for /images/:path*");
  const cacheControl = images.headers.find((h) => h.key === "Cache-Control")?.value ?? "";
  assert.match(cacheControl, /^public, max-age=604800\b/);
  assert.doesNotMatch(cacheControl, /immutable/, "not content-hashed, so not immutable");
  // Nothing else (pages, API, payments) gets a cache header from this rule.
  assert.equal(rules.length, 1);
});
