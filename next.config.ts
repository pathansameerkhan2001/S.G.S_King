import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Product/hero media lives in a private S3 bucket and is streamed by /api/media
    // (immutable, content-addressed keys). Only these local paths may be optimized;
    // no query strings, no remote hosts, so the optimizer can't be abused as a proxy.
    localPatterns: [
      { pathname: "/api/media/**", search: "" },
      { pathname: "/images/**", search: "" },
    ],
    formats: ["image/avif", "image/webp"],
    qualities: [70, 75],
    // Every width is a separate file that is generated the first time somebody needs it
    // (up to ~3 s), so a short list means visitors share files that already exist. 480
    // covers two-column product cards on 3x phones, which otherwise jumped to 640.
    // Admin previews use 256, 384, 640 and 1080 (PreviewWidth): keep those.
    imageSizes: [96, 192, 256, 320, 384, 480],
    deviceSizes: [640, 828, 1080, 1200, 1920, 2560],
    // Product originals are a few MB at most; refuse anything absurd.
    maximumResponseBody: 25_000_000,
  },
  async headers() {
    return [
      {
        // Brand, category-hero and built-in product images. Public files default to
        // max-age=0, so browsers re-checked every one (and every /_next/image variant,
        // which inherits this upstream header) on each page view. They are not
        // content-hashed, so the TTL is a week, not a year: give a replaced image a
        // new file name to make it show immediately.
        source: "/images/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
    ];
  },
  experimental: {
    proxyClientMaxBodySize: "30mb",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
