import type { Metadata } from "next";
import { Suspense } from "react";

import { HeroForm } from "@/components/admin/HeroForm";
import { AdminLoading, AdminPageHeader, ErrorState, Flash } from "@/components/admin/ui";
import { mediaLibrary, previewsFor } from "@/lib/server/admin-data";
import { requireAdmin } from "@/lib/server/auth";
import { load } from "@/lib/server/load";
import { readDoc } from "@/lib/server/repo/documents";
import { resolveHeroConfig } from "@/lib/storefront/cms";

import { saveHero } from "../content-actions";

export const metadata: Metadata = { title: "Hero Section" };

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin("/admin/hero");
  const params = await searchParams;
  const res = await load(async () => {
    const [doc, library] = await Promise.all([readDoc("homepage"), mediaLibrary("homepage")]);
    const config = resolveHeroConfig(doc.data?.hero);
    const previews = await previewsFor([
      config.desktopImageKey,
      config.desktopVideoKey,
      config.desktopPosterKey,
      config.mobileImageKey,
      config.mobileVideoKey,
      config.mobilePosterKey,
    ]);
    return { doc, config, library, previews };
  });
  if (!res.ok) return <ErrorState {...res} />;
  const { doc, config, library, previews } = res.data;

  return (
    <>
      <Flash params={params} />
      {!doc.data?.hero && (
        <p className="mb-4 rounded-xl border border-gold/50 bg-gold-pale/60 px-4 py-3 font-sans text-sm text-ink">
          No custom hero configuration saved yet. Showing the current website defaults—save when ready to store them in AWS.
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
        title="Hero Section"
        description="Manage homepage hero copy, call-to-action buttons, desktop/mobile images or videos, and display framing."
        crumbs={[{ label: "Hero Section" }]}
      />
      <Suspense fallback={<AdminLoading label="Loading hero settings" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
