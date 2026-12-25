/**
 * Generates the site's optimized images ahead of visitors.
 *
 * The image optimizer creates each size the first time somebody asks for it, which
 * takes 0.3–3 s; afterwards it is served from the cache in well under 0.1 s. Run this
 * after a deployment, or after adding products, so no customer is the first one:
 *
 *   npm run warm-images                              (https://www.sgskingfoods.com)
 *   npm run warm-images -- http://localhost:3000
 *
 * It only reads public pages and images, a few at a time, and requests just the
 * sizes that common phones and computers choose.
 */
import { pathToFileURL } from "node:url";

/** Viewport width (CSS px) and pixel density of common devices. */
export const DEVICES = [
  [360, 3], [390, 3], [412, 2.625], [430, 3], [768, 2], [1366, 1], [1440, 2], [1536, 1.25], [1920, 1],
];
const CONCURRENCY = 4;

/** Width in CSS px that a `sizes` attribute gives for a viewport. */
export function sizeFor(sizes, viewport) {
  for (const part of sizes.split(/,(?![^(]*\))/)) {
    const [, min, length] = part.trim().match(/^(?:\(min-width:\s*(\d+)px\)\s*)?(.+)$/) ?? [];
    if (!length || (min && viewport < Number(min))) continue;
    const terms = length.replace(/^calc\((.*)\)$/, "$1").match(/[+-]?\s*[\d.]+(?:vw|px)/g) ?? [];
    return terms.reduce((sum, term) => {
      const value = parseFloat(term.replace(/\s/g, ""));
      return sum + (term.endsWith("vw") ? (value * viewport) / 100 : value);
    }, 0);
  }
  return viewport;
}

/** URLs browsers may pick: the first one that is sharp enough or, on ordinary screens, the one just below when it is close. */
export function pickUrls(srcSet, sizes, [viewport, density]) {
  const all = srcSet
    .split(/,\s+/)
    .map((c) => c.trim().split(/\s+/))
    .filter(([, w]) => w?.endsWith("w"))
    .map(([url, w]) => ({ url, density: parseInt(w, 10) / sizeFor(sizes, viewport) }))
    .sort((a, b) => a.density - b.density);
  if (all.length === 0) return [];
  const found = all.findIndex((c) => c.density >= density);
  const index = found === -1 ? all.length - 1 : found;
  const below = all[index - 1];
  return below && density < 1.5 && density <= Math.sqrt(below.density * all[index].density) ? [below.url, all[index].url] : [all[index].url];
}

/** Every optimized image URL one page needs on the devices above. */
export function pageImageUrls(html) {
  const urls = new Set();
  for (const [tag] of html.matchAll(/<(?:img|source)\b[^>]*>/gi)) {
    const attr = (name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1].replaceAll("&amp;", "&");
    const srcSet = attr("srcset");
    if (!srcSet?.includes("/_next/image")) continue;
    for (const device of DEVICES) for (const url of pickUrls(srcSet, attr("sizes") ?? "100vw", device)) urls.add(url);
  }
  return urls;
}

async function pool(items, work) {
  const queue = [...items];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length) await work(queue.shift());
  }));
}

async function main() {
  const base = new URL(process.argv[2] ?? "https://www.sgskingfoods.com").origin;
  const started = Date.now();

  // Only the paths are used, so this also works if the sitemap names another host.
  const sitemap = await (await fetch(`${base}/sitemap.xml`)).text();
  const paths = new Set(["/", ...[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname)]);
  const images = new Set();
  const failed = [];
  await pool(paths, async (path) => {
    const res = await fetch(base + path);
    if (res.ok) for (const url of pageImageUrls(await res.text())) images.add(url);
    else failed.push(`${res.status} ${path}`);
  });
  console.log(`${paths.size} pages use ${images.size} image files. Checking them…`);

  let created = 0;
  let slowest = 0;
  await pool(images, async (url) => {
    const t = performance.now();
    try {
      const res = await fetch(base + url, { headers: { accept: "image/avif,image/webp,image/*,*/*;q=0.8" } });
      await res.arrayBuffer();
      if (!res.ok) failed.push(`${res.status} ${url}`);
      if ((res.headers.get("x-vercel-cache") ?? res.headers.get("x-nextjs-cache")) === "MISS") created++;
      slowest = Math.max(slowest, performance.now() - t);
    } catch (e) {
      failed.push(`${e.message} ${url}`);
    }
  });

  console.log(`Done in ${Math.round((Date.now() - started) / 1000)} s: ${created} created, ${images.size - created - failed.length} already ready, slowest ${Math.round(slowest)} ms.`);
  if (failed.length) {
    console.error(`${failed.length} failed:\n${failed.join("\n")}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
