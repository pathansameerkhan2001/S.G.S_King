import { NextResponse } from "next/server";

import type { MediaKind } from "@/lib/admin/media-validation";
import { getAdminSession, isSameOrigin } from "@/lib/server/auth";
import { getAwsDataConfig } from "@/lib/server/env";
import { actionError } from "@/lib/server/load";
import { mediaFolders, mediaPreviewUrl, uploadMedia, type MediaFolder } from "@/lib/server/repo/media";

/** Image/video upload (multipart). ADMIN session + same-origin required. */
export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await isSameOrigin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  let maxAllowedBytes = 26 * 1024 * 1024;
  try {
    maxAllowedBytes = getAwsDataConfig().maxVideoUploadBytes + 1024 * 1024;
  } catch {
    // Allow uploadMedia to surface structured ConfigError if AWS env is missing.
  }

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > maxAllowedBytes) return NextResponse.json({ error: "File too large." }, { status: 413 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload." }, { status: 400 });
  }
  const file = form.get("file");
  const folder = String(form.get("folder") ?? "");
  const kindParam = String(form.get("kind") ?? "image");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file received." }, { status: 400 });
  if (!mediaFolders.includes(folder as MediaFolder)) return NextResponse.json({ error: "Invalid folder." }, { status: 400 });

  const allowedKinds: MediaKind[] =
    kindParam === "video" ? ["video"] : kindParam === "any" ? ["image", "video"] : ["image"];

  try {
    const { key, kind } = await uploadMedia(file, folder as MediaFolder, session.email ?? session.sub, allowedKinds);
    return NextResponse.json({ key, kind, url: mediaPreviewUrl(key, 640) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: actionError(e).message }, { status: 400 });
  }
}
