import type { Metadata } from "next";
import { Suspense } from "react";

import { ProductForm } from "@/components/admin/ProductForm";
import { AdminLoading, AdminPageHeader, ErrorState } from "@/components/admin/ui";
import { getStaticStorefrontProductInputs } from "@/lib/admin/static-catalog-seed";
import { mediaLibrary } from "@/lib/server/admin-data";
import { requireAdmin } from "@/lib/server/auth";
import { load } from "@/lib/server/load";
import { listCategories } from "@/lib/server/repo/catalog";
import { categories as staticCategories } from "@/content/categories";

import { saveProduct } from "../actions";

export const metadata: Metadata = { title: "New Product" };

async function NewProductContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin("/admin/products/new");
  const params = await searchParams;
  const fromStatic = typeof params.fromStatic === "string" ? params.fromStatic : undefined;
  const prefill = fromStatic ? getStaticStorefrontProductInputs().find((p) => p.slug === fromStatic) : undefined;

  const res = await load(() => Promise.all([listCategories(), mediaLibrary("products")]));
  if (!res.ok) return <ErrorState {...res} />;
  const [dynamoCategories, library] = res.data;

  const categories =
    dynamoCategories.length > 0
      ? dynamoCategories
      : staticCategories.map((c) => ({ categoryId: c.slug, name: c.name }));

  return (
    <>
      {prefill && (
        <p className="mb-4 rounded-xl border border-gold/50 bg-gold-pale/60 px-4 py-3 font-sans text-sm text-ink">
          Editing built-in storefront product <strong>{prefill.name}</strong>. Saving creates its editable record in DynamoDB.
        </p>
      )}
      <ProductForm action={saveProduct} prefill={prefill} categories={categories} library={library} previews={{}} />
    </>
  );
}

export default function NewProductPage({ searchParams }: PageProps<"/admin/products/new">) {
  return (
    <>
      <AdminPageHeader title="New Product" crumbs={[{ label: "Products", href: "/admin/products" }, { label: "New" }]} />
      <Suspense fallback={<AdminLoading />}>
        <NewProductContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
