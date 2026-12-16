import { GetObjectCommand, S3ServiceException } from "@aws-sdk/client-s3";

import { mediaKey } from "@/lib/admin/schemas";
import { bucket, s3Client } from "@/lib/server/aws";
import { ConfigError } from "@/lib/server/env";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
  "video/mp4",
  "video/webm",
]);

/**
 * Streams validated media objects from the private S3 bucket to the storefront,
 * supporting HTTP Range requests for HTML5 video playback without exposing AWS credentials
 * or making the S3 bucket public.
 */
export async function GET(request: Request, context: { params: Promise<{ key: string[] }> }) {
  const { key: segments } = await context.params;
  const key = `media/${segments.join("/")}`;
  if (!mediaKey.safeParse(key).success) {
    return new Response("Not found", { status: 404 });
  }

  const range = request.headers.get("range") ?? undefined;
  try {
    const res = await s3Client().send(
      new GetObjectCommand({
        Bucket: bucket(),
        Key: key,
        ...(range ? { Range: range } : {}),
      }),
    );

    const contentType = res.ContentType?.split(";")[0]?.trim().toLowerCase() ?? "";
    if (!ALLOWED_TYPES.has(contentType) || !res.Body) {
      return new Response("Unsupported media type", { status: 404 });
    }

    const headers = new Headers();
    headers.set("Content-Type", contentType);
    // Keys are unique per upload (UUID names), so the bytes behind a URL never change.
    // s-maxage lets the CDN cache full responses too (instead of re-streaming from S3);
    // partial (Range) responses for video are left to the browser cache.
    headers.set(
      "Cache-Control",
      res.ContentRange ? "public, max-age=31536000, immutable" : "public, max-age=31536000, s-maxage=31536000, immutable",
    );
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Accept-Ranges", res.AcceptRanges ?? "bytes");
    if (res.ContentLength !== undefined) headers.set("Content-Length", String(res.ContentLength));
    if (res.ContentRange) headers.set("Content-Range", res.ContentRange);
    if (res.ETag) headers.set("ETag", res.ETag);

    const status = res.ContentRange ? 206 : 200;
    return new Response(res.Body.transformToWebStream(), { status, headers });
  } catch (e) {
    if (e instanceof ConfigError) {
      return new Response("Media backend unavailable", { status: 503 });
    }
    if (e instanceof S3ServiceException) {
      const code = e.$metadata.httpStatusCode;
      if (code === 404 || e.name === "NoSuchKey") return new Response("Not found", { status: 404 });
      if (code === 416) return new Response("Range Not Satisfiable", { status: 416 });
    }
    console.error("[media] proxy error", e);
    return new Response("Media unavailable", { status: 502 });
  }
}
