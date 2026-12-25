import { Eye, EyeOff, Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ConfirmSubmit } from "@/components/admin/forms";
import { AdminLoading, AdminPageHeader, Badge, EmptyState, ErrorState, Flash, matchesQ, primaryButton, TableWrap, td, th } from "@/components/admin/ui";
import { previewsFor } from "@/lib/server/admin-data";
import { requireAdmin } from "@/lib/server/auth";
import { load } from "@/lib/server/load";
import { listCategories, listProducts } from "@/lib/server/repo/catalog";
import { readDoc } from "@/lib/server/repo/documents";
import { mergeCategoriesForAdmin } from "@/lib/storefront/catalog-merge";

import { importStorefrontCategories, removeCategory, toggleCategoryVisibility } from "./actions";

export const metadata: Metadata = { title: "Categories" };

async function CategoriesContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin("/admin/categories");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : undefined;
  const res = await load(async () => {
    const [dynamoCategories, products, settingsDoc] = await Promise.all([
      listCategories(),
      listProducts(),
      readDoc("settings"),
    ]);
    const merged = mergeCategoriesForAdmin(dynamoCategories, settingsDoc.data?.suppressedStaticCategorySlugs ?? []);
    const previews = await previewsFor(merged.map((c) => c.imageKey));
    return { merged, products, previews };
  });
  if (!res.ok) return <ErrorState {...res} />;
  const { merged: categories, products, previews } = res.data;
  const counts = new Map<string, number>();
  products.forEach((p) => counts.set(p.categoryId, (counts.get(p.categoryId) ?? 0) + 1));
  const staticCount = categories.filter((c) => c.source === "static").length;
  const rows = categories.filter((c) => matchesQ(q, c.name, c.categoryId, c.description));

  return (
    <>
      <Flash params={params} />
      {staticCount > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/50 bg-gold-pale/65 px-4 py-3">
          <p className="font-sans text-sm text-ink">
            <strong>{staticCount} built-in storefront categor{staticCount === 1 ? "y is" : "ies are"}</strong> not yet saved in DynamoDB.
          </p>
          <ConfirmSubmit
            action={importStorefrontCategories}
            label="Import storefront categories"
            title="Import missing storefront categories?"
            description="Creates missing built-in categories with their descriptions and fallback illustrations. Existing DynamoDB categories are never overwritten."
            hidden={{}}
            confirmLabel="Import"
            icon="import"
          />
        </div>
      )}

      {categories.length === 0 ? (
        <EmptyState
          title="No categories yet"
          text="Import the 7 categories already shown on the storefront, or create your own."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <ConfirmSubmit
                action={importStorefrontCategories}
                label="Import storefront categories"
                title="Import the 7 storefront categories?"
                description="Creates missing built-in categories. Existing categories are not changed."
                hidden={{}}
                confirmLabel="Import"
                icon="import"
              />
              <Link href="/admin/categories/new" className={primaryButton}>
                <Plus aria-hidden="true" className="size-4" />
                Add category
              </Link>
            </div>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState title="No categories match" />
      ) : (
        <TableWrap label="Categories">
          <thead>
            <tr>
              <th scope="col" className={th}>Order</th>
              <th scope="col" className={th}>Category</th>
              <th scope="col" className={th}>Products</th>
              <th scope="col" className={th}>Status</th>
              <th scope="col" className={`${th} text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const thumb = (c.imageKey ? previews[c.imageKey] : undefined) ?? c.fallbackImageUrl;
              return (
                <tr key={c.categoryId} className="hover:bg-cream/40">
                  <td className={td}>{c.displayOrder}</td>
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      <div className="size-10 shrink-0 overflow-hidden rounded-lg border border-gold/30 bg-cream">
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element -- presigned S3 URL or built-in SVG
                          <img src={thumb} alt={c.name} loading="lazy" decoding="async" className="size-full object-cover" />
                        ) : (
                          <span className="grid size-full place-items-center text-[0.6rem] text-umber">—</span>
                        )}
                      </div>
                      <div>
                        <Link href={`/admin/categories/${c.categoryId}`} className="font-semibold hover:text-burgundy hover:underline">
                          {c.name}
                        </Link>
                        <div className="text-xs text-umber">/categories/{c.categoryId}</div>
                      </div>
                    </div>
                  </td>
                  <td className={td}>{counts.get(c.categoryId) ?? 0}</td>
                  <td className={td}>
                    <div className="flex flex-wrap gap-1">
                      {c.visible ? <Badge tone="good">Visible</Badge> : <Badge>Hidden</Badge>}
                      <Badge tone={c.source === "dynamodb" ? "neutral" : "warn"}>
                        {c.source === "dynamodb" ? "DynamoDB" : "Storefront default"}
                      </Badge>
                    </div>
                  </td>
                  <td className={`${td} text-right`}>
                    <div className="flex justify-end gap-1">
                      {c.source === "dynamodb" && (
                        <>
                          <Link
                            href={`/admin/categories/${c.categoryId}`}
                            aria-label={`Edit ${c.name}`}
                            className="grid size-10 place-items-center rounded-xl text-burgundy hover:bg-gold-pale"
                          >
                            <Pencil aria-hidden="true" className="size-4" />
                          </Link>
                          <form action={toggleCategoryVisibility}>
                            <input type="hidden" name="id" value={c.categoryId} />
                            <button
                              type="submit"
                              aria-label={c.visible ? `Hide ${c.name}` : `Restore ${c.name}`}
                              title={c.visible ? "Hide from storefront" : "Show on storefront"}
                              className="grid size-10 place-items-center rounded-xl text-umber hover:bg-gold-pale hover:text-burgundy"
                            >
                              {c.visible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
                            </button>
                          </form>
                          <ConfirmSubmit
                            compact
                            action={removeCategory}
                            label={`Delete ${c.name}`}
                            title={`Delete “${c.name}”?`}
                            description="Categories that still contain products cannot be deleted."
                            hidden={{ id: c.categoryId, version: c.version ?? 1 }}
                          />
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
      )}
    </>
  );
}

export default function CategoriesPage({ searchParams }: PageProps<"/admin/categories">) {
  return (
    <>
      <AdminPageHeader
        title="Categories"
        description="Name, describe, order and show or hide product categories."
        crumbs={[{ label: "Categories" }]}
        actions={
          <Link href="/admin/categories/new" className={primaryButton}>
            <Plus aria-hidden="true" className="size-4" />
            Add category
          </Link>
        }
      />
      <Suspense fallback={<AdminLoading label="Loading categories" />}>
        <CategoriesContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
