import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CategoryForm } from "@/components/admin/CategoryForm";
import { ConfirmSubmit } from "@/components/admin/forms";
import { AdminLoading, AdminPageHeader, ErrorState } from "@/components/admin/ui";
import { mediaLibrary, previewsFor } from "@/lib/server/admin-data";
import { requireAdmin } from "@/lib/server/auth";
import { load } from "@/lib/server/load";
import { getCategory } from "@/lib/server/repo/catalog";

import { removeCategory, saveCategory } from "../actions";

export const metadata: Metadata = { title: "Edit Category" };

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdmin(`/admin/categories/${id}`);
  if (!/^[a-z0-9-]{2,80}$/.test(id)) notFound();
  const res = await load(async () => {
    const [category, library] = await Promise.all([getCategory(id), mediaLibrary("categories")]);
    return { category, library, previews: await previewsFor([category?.imageKey]) };
  });
  if (!res.ok) return <ErrorState {...res} />;
  const category = res.data.category;
  if (!category) notFound();
  return (
    <>
      <AdminPageHeader
        title={category.name}
        crumbs={[{ label: "Categories", href: "/admin/categories" }, { label: category.name }]}
        actions={
          <ConfirmSubmit
            action={removeCategory}
            label="Delete category"
            title={`Delete “${category.name}”?`}
            description="Categories that still contain products cannot be deleted."
            hidden={{ id: category.categoryId, version: category.version }}
          />
        }
      />
      <CategoryForm action={saveCategory} category={category} library={res.data.library} previews={res.data.previews} />
    </>
  );
}

export default function EditCategoryPage({ params }: PageProps<"/admin/categories/[id]">) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Content params={params} />
    </Suspense>
  );
}
