import type { Metadata } from "next";
import { Suspense } from "react";

import { HeroForm } from "@/components/admin/HeroForm";
import { AdminLoading, AdminPageHeader, ErrorState, Flash } from "@/components/admin/ui";
import { mediaLibrary, previewsFor } from "@/lib/server/admin-data";
import { requireAdmin } from "@/lib/server/auth";
import { load } from "@/lib/server/load";
import { readDoc } from "@/lib/server/repo/documents";
import { resolveHeroSliderConfig } from "@/lib/storefront/cms";

import { saveHero } from "../content-actions";

export const metadata: Metadata = { title: "Hero Slider" };

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin("/admin/hero");
  const params = await searchParams;
  const res = await load(async () => {
    const [doc, library] = await Promise.all([readDoc("homepage"), mediaLibrary("homepage")]);
    const config = resolveHeroSliderConfig(doc.data);
    const keys = config.slides.flatMap((s) => [s.desktopImageKey, s.mobileImageKey]);
    const previews = await previewsFor(keys);
    return { doc, config, library, previews };
  });
  if (!res.ok) return <ErrorState {...res} />;
  const { doc, config, library, previews } = res.data;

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
      />
    </>
  );
}

export default function HeroAdminPage({ searchParams }: PageProps<"/admin/hero">) {
  return (
    <>
      <AdminPageHeader
        title="Hero Slider"
        description="Manage image-only homepage hero slides: upload separate desktop & mobile banners, reorder slides, enable/disable, and publish live."
        crumbs={[{ label: "Hero Slider" }]}
      />
      <Suspense fallback={<AdminLoading label="Loading hero slider" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
