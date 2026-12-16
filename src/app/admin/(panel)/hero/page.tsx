import type { Metadata } from "next";
import { Suspense } from "react";

import { HeroForm } from "@/components/admin/HeroForm";
import { AdminLoading, AdminPageHeader, ErrorState, Flash } from "@/components/admin/ui";
import { mediaLibrary, previewsFor } from "@/lib/server/admin-data";
import { requireAdmin } from "@/lib/server/auth";
import { getAwsDataConfig } from "@/lib/server/env";
import { load } from "@/lib/server/load";
import { readDoc } from "@/lib/server/repo/documents";
import { resolveHeroSliderConfig } from "@/lib/storefront/cms";

import { saveHero } from "../content-actions";

export const metadata: Metadata = { title: "Hero Section" };

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin("/admin/hero");
  const params = await searchParams;
  const res = await load(async () => {
    const [doc, library] = await Promise.all([readDoc("homepage"), mediaLibrary("homepage", 1080)]);
    const config = resolveHeroSliderConfig(doc.data);
    const v = config.video;
    const keys = [...config.slides.flatMap((s) => [s.desktopImageKey, s.mobileImageKey]), v?.desktopVideoKey, v?.mobileVideoKey, v?.posterKey, v?.mobilePosterKey];
    const previews = await previewsFor(keys, 1080);
    return { doc, config, library, previews, maxVideoBytes: getAwsDataConfig().maxVideoUploadBytes };
  });
  if (!res.ok) return <ErrorState {...res} />;
  const { doc, config, library, previews, maxVideoBytes } = res.data;

  return (
    <>
      <Flash params={params} />
      {!doc.data?.heroSlider && (
        <p className="mb-4 rounded-xl border border-gold/50 bg-gold-pale/60 px-4 py-3 font-sans text-sm text-ink">
          No Hero Slider slides configured yet. Add, reorder, and publish desktop &amp; mobile slide images below — until a slide is published, the homepage shows the built-in hero photo.
        </p>
      )}
      <HeroForm
        action={saveHero}
        initial={config}
        etag={doc.etag}
        library={library}
        previews={previews}
        maxVideoBytes={maxVideoBytes}
      />
    </>
  );
}

export default function HeroAdminPage({ searchParams }: PageProps<"/admin/hero">) {
  return (
    <>
      <AdminPageHeader
        title="Hero Section"
        description="Show a hero video (upload or URL, with poster and text), or image slides with separate desktop & mobile banners. The slides are the fallback whenever the video is off."
        crumbs={[{ label: "Hero Section" }]}
      />
      <Suspense fallback={<AdminLoading label="Loading hero slider" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
