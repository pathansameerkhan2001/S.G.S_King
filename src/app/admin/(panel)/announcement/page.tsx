import type { Metadata } from "next";
import { Suspense } from "react";

import { AnnouncementForm } from "@/components/admin/AnnouncementForm";
import { AdminLoading, AdminPageHeader, ErrorState, Flash } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/server/auth";
import { load } from "@/lib/server/load";
import { readDoc } from "@/lib/server/repo/documents";
import { resolveAnnouncementBarConfig } from "@/lib/storefront/cms";

import { saveAnnouncementBar } from "../content-actions";

export const metadata: Metadata = { title: "Announcement Bar" };

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin("/admin/announcement");
  const params = await searchParams;
  const res = await load(() => readDoc("settings"));
  if (!res.ok) return <ErrorState {...res} />;

  const initial = resolveAnnouncementBarConfig(res.data.data);

  return (
    <>
      <Flash params={params} />
      {!res.data.data?.announcementBar && (
        <p className="mb-4 rounded-xl border border-gold/50 bg-gold-pale/60 px-4 py-3 font-sans text-sm text-ink">
          No custom announcement bar configuration saved yet. Showing the current website defaults—save when ready to store them in AWS.
        </p>
      )}
      <AnnouncementForm action={saveAnnouncementBar} initial={initial} etag={res.data.etag} />
    </>
  );
}

export default function AnnouncementAdminPage({ searchParams }: PageProps<"/admin/announcement">) {
  return (
    <>
      <AdminPageHeader
        title="Announcement Bar"
        description="Manage the promotional bar shown at the top of the storefront across desktop and mobile."
        crumbs={[{ label: "Announcement Bar" }]}
      />
      <Suspense fallback={<AdminLoading label="Loading announcement bar settings" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
