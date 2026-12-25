import { ChevronLeft, ChevronRight, Download, Eye, EyeOff, FileSpreadsheet, Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { categories as staticCategories } from "@/content/categories";
import { ConfirmSubmit } from "@/components/admin/forms";
import {
  AdminLoading,
  AdminPageHeader,
  Badge,
  EmptyState,
  ErrorState,
  Flash,
  formatInr,
  matchesQ,
  primaryButton,
  secondaryButton,
  TableWrap,
  td,
  th,
} from "@/components/admin/ui";
import { previewsFor } from "@/lib/server/admin-data";
import { requireAdmin } from "@/lib/server/auth";
import { load } from "@/lib/server/load";
import { listCategories, listProducts } from "@/lib/server/repo/catalog";
import { readDoc } from "@/lib/server/repo/documents";
import { mergeProductsForAdmin } from "@/lib/storefront/catalog-merge";

import {
  importBuiltInStorefrontProducts,
  removeProduct,
  removeStaticFallbackProduct,
  toggleProductVisibility,
} from "./actions";

export const metadata: Metadata = { title: "Products" };

const PAGE_SIZE = 15;
type Params = Record<string, string | string[] | undefined>;

async function ProductsContent({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdmin("/admin/products");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : undefined;
  const category = typeof params.category === "string" ? params.category : "";
  const status = typeof params.status === "string" ? params.status : "";
  const pageRaw = typeof params.page === "string" ? Number(params.page) : 1;

  const res = await load(async () => {
    const [dynamoProducts, dynamoCategories, settingsDoc] = await Promise.all([
      listProducts(),
      listCategories(),
      readDoc("settings"),
    ]);
    const rows = mergeProductsForAdmin(dynamoProducts, settingsDoc.data?.suppressedStaticSlugs ?? []);
    const thumbKeys = rows.map((r) => r.images[0]).filter((k): k is string => Boolean(k));
    const previews = await previewsFor(thumbKeys);
    return { rows, dynamoCategories, previews };
  });
  if (!res.ok) return <ErrorState {...res} />;

  const { rows: allRows, dynamoCategories, previews } = res.data;
  const categories =
    dynamoCategories.length > 0
      ? dynamoCategories
      : staticCategories.map((c) => ({ categoryId: c.slug, name: c.name }));
  const categoryName = new Map(categories.map((c) => [c.categoryId, c.name]));

  const staticCount = allRows.filter((r) => r.source === "static").length;
  const dynamoCount = allRows.filter((r) => r.source === "dynamodb").length;

  const filtered = allRows.filter((p) => {
    if (!matchesQ(q, p.name, p.slug, p.sku, categoryName.get(p.categoryId))) return false;
    if (category && p.categoryId !== category) return false;
    if (status === "visible" && !p.visible) return false;
    if (status === "hidden" && p.visible) return false;
    if (status === "bestseller" && !p.isBestseller) return false;
    if (status === "out_of_stock" && p.availability !== "out_of_stock") return false;
    if (status === "low_stock" && p.availability !== "low_stock") return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Number.isFinite(pageRaw) ? Math.min(totalPages, Math.max(1, Math.trunc(pageRaw))) : 1;
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const exportParams = new URLSearchParams();
  if (q) exportParams.set("q", q);
  if (category) exportParams.set("category", category);
  if (status) exportParams.set("status", status);
  const filteredExportHref = `/api/admin/products/export${exportParams.toString() ? `?${exportParams}` : ""}`;

  const pageHref = (p: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (category) sp.set("category", category);
    if (status) sp.set("status", status);
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return qs ? `/admin/products?${qs}` : "/admin/products";
  };

  return (
    <>
      <Flash params={params} />

      {staticCount > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/50 bg-gold-pale/65 px-4 py-3">
          <div className="font-sans text-sm text-ink">
            <strong>{staticCount} built-in storefront product(s)</strong> (including Sweets &amp; Chikkis) are displayed below from the storefront fallback catalog ({dynamoCount} saved in DynamoDB). Import them into DynamoDB for full editing, stock tracking, and bulk updates.
          </div>
          <ConfirmSubmit
            action={importBuiltInStorefrontProducts}
            label={`Import ${staticCount} storefront products`}
            title={`Import ${staticCount} storefront products to DynamoDB?`}
            description="Creates missing categories and imports only built-in storefront products whose slug/SKU is not already in DynamoDB. Existing DynamoDB products are never overwritten."
            hidden={{}}
            confirmLabel="Import products"
            icon="import"
          />
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <form className="flex flex-wrap items-end gap-2" role="search" aria-label="Filter products">
          {q && <input type="hidden" name="q" value={q} />}
          <label className="font-sans text-xs font-semibold text-umber">
            Category
            <select name="category" defaultValue={category} className="mt-1 block h-10 rounded-xl border border-gold/45 bg-ivory px-3 text-sm">
              <option value="">All</option>
              {categories.map((c) => (
                <option key={c.categoryId} value={c.categoryId}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="font-sans text-xs font-semibold text-umber">
            Status
            <select name="status" defaultValue={status} className="mt-1 block h-10 rounded-xl border border-gold/45 bg-ivory px-3 text-sm">
              <option value="">All</option>
              <option value="visible">Active / Visible</option>
              <option value="hidden">Hidden</option>
              <option value="bestseller">Bestsellers</option>
              <option value="low_stock">Low stock</option>
              <option value="out_of_stock">Out of stock</option>
            </select>
          </label>
          <button type="submit" className="h-10 rounded-xl border border-gold/50 px-4 font-sans text-sm font-semibold text-burgundy hover:bg-gold-pale">
            Apply
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 font-sans text-xs">
          <a href="/api/admin/products/export" className={secondaryButton}>
            <Download aria-hidden="true" className="size-4" />
            Export All (.xlsx)
          </a>
          {(q || category || status) && (
            <a href={filteredExportHref} className={secondaryButton}>
              <Download aria-hidden="true" className="size-4" />
              Export Filtered ({filtered.length})
            </a>
          )}
          <Link href="/admin/products/import" className={secondaryButton}>
            <FileSpreadsheet aria-hidden="true" className="size-4" />
            Import Excel / CSV
          </Link>
        </div>
      </div>

      <p className="mb-3 font-sans text-sm text-umber" role="status">
        Showing {paged.length} of {filtered.length} matching products ({allRows.length} total)
      </p>

      {allRows.length === 0 ? (
        <EmptyState
          title="No products yet"
          text="Add your first product or import from Excel."
          action={
            <Link href="/admin/products/new" className={primaryButton}>
              <Plus aria-hidden="true" className="size-4" />
              Add product
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState title="No products match" text="Try a different search or filter." />
      ) : (
        <>
          <TableWrap label="Products">
            <thead>
              <tr>
                <th scope="col" className={th}>Product</th>
                <th scope="col" className={th}>SKU</th>
                <th scope="col" className={th}>Category</th>
                <th scope="col" className={th}>Price</th>
                <th scope="col" className={th}>Stock</th>
                <th scope="col" className={th}>Status</th>
                <th scope="col" className={`${th} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((p) => {
                const prices = p.variants.map((v) => v.price);
                const tracked = p.variants.filter((v) => typeof v.stock === "number");
                const thumbSrc = (p.images[0] ? previews[p.images[0]] : undefined) ?? p.fallbackImageUrl;
                const editHref =
                  p.source === "dynamodb" && p.productId
                    ? `/admin/products/${p.productId}`
                    : `/admin/products/new?fromStatic=${encodeURIComponent(p.slug)}`;

                return (
                  <tr key={`${p.source}-${p.productId ?? p.slug}`} className="hover:bg-cream/40">
                    <td className={td}>
                      <div className="flex items-center gap-3">
                        <div className="size-11 shrink-0 overflow-hidden rounded-lg border border-gold/30 bg-cream">
                          {thumbSrc ? (
                            // eslint-disable-next-line @next/next/no-img-element -- presigned S3 URL or built-in SVG
                            <img src={thumbSrc} alt={p.name} loading="lazy" decoding="async" className="size-full object-cover" />
                          ) : (
                            <span className="grid size-full place-items-center text-[0.6rem] text-umber">—</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <Link href={editHref} className="font-semibold text-ink hover:text-burgundy hover:underline">
                            {p.name}
                          </Link>
                          <div className="text-xs text-umber">
                            /{p.slug} · {p.variants.length} size(s)
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className={`${td} font-mono text-xs text-umber`}>{p.sku}</td>
                    <td className={td}>{categoryName.get(p.categoryId) ?? <Badge tone="bad">{p.categoryId}</Badge>}</td>
                    <td className={td}>
                      {formatInr(Math.min(...prices))}
                      {prices.length > 1 && ` – ${formatInr(Math.max(...prices))}`}
                    </td>
                    <td className={td}>
                      {p.availability === "out_of_stock" ? (
                        <Badge tone="bad">Out of stock</Badge>
                      ) : p.availability === "low_stock" ? (
                        <Badge tone="warn">Low stock</Badge>
                      ) : (
                        <Badge tone="good">In stock</Badge>
                      )}
                      {tracked.length > 0 && (
                        <div className="mt-0.5 text-xs text-umber">
                          {tracked.reduce((n, v) => n + (v.stock ?? 0), 0)} units
                        </div>
                      )}
                    </td>
                    <td className={td}>
                      <div className="flex flex-wrap gap-1">
                        {p.visible ? <Badge tone="good">Visible</Badge> : <Badge>Hidden</Badge>}
                        {p.isBestseller && <Badge tone="info">Bestseller</Badge>}
                        {p.source === "static" ? (
                          <Badge tone="warn">Storefront default</Badge>
                        ) : (
                          <Badge>DynamoDB</Badge>
                        )}
                      </div>
                    </td>
                    <td className={`${td} text-right`}>
                      <div className="flex justify-end gap-1">
                        <Link
                          href={editHref}
                          aria-label={`Edit ${p.name}`}
                          className="grid size-10 place-items-center rounded-xl text-burgundy hover:bg-gold-pale"
                        >
                          <Pencil aria-hidden="true" className="size-4" />
                        </Link>
                        {p.source === "dynamodb" && p.productId && (
                          <>
                            <form action={toggleProductVisibility}>
                              <input type="hidden" name="id" value={p.productId} />
                              <button
                                type="submit"
                                aria-label={p.visible ? `Hide ${p.name}` : `Restore ${p.name}`}
                                title={p.visible ? "Hide from storefront" : "Show on storefront"}
                                className="grid size-10 place-items-center rounded-xl text-umber hover:bg-gold-pale hover:text-burgundy"
                              >
                                {p.visible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
                              </button>
                            </form>
                            <ConfirmSubmit
                              compact
                              action={removeProduct}
                              label={`Delete ${p.name}`}
                              title={`Delete “${p.name}”?`}
                              description="This permanently removes the product from DynamoDB. Products used in a combo cannot be deleted."
                              hidden={{ id: p.productId, version: p.version ?? 1 }}
                            />
                          </>
                        )}
                        {p.source === "static" && (
                          <ConfirmSubmit
                            compact
                            action={removeStaticFallbackProduct}
                            label={`Hide ${p.name}`}
                            title={`Remove “${p.name}” from storefront?`}
                            description="Hides this built-in storefront product without modifying source files."
                            hidden={{ slug: p.slug }}
                            confirmLabel="Remove"
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>

          {totalPages > 1 && (
            <nav aria-label="Products pagination" className="mt-4 flex items-center justify-between">
              <p className="font-sans text-xs text-umber">
                Page {currentPage} of {totalPages}
              </p>
              <div className="flex items-center gap-2">
                {currentPage > 1 ? (
                  <Link href={pageHref(currentPage - 1)} className={secondaryButton}>
                    <ChevronLeft aria-hidden="true" className="size-4" />
                    Previous
                  </Link>
                ) : (
                  <span className={`${secondaryButton} pointer-events-none opacity-40`}>
                    <ChevronLeft aria-hidden="true" className="size-4" />
                    Previous
                  </span>
                )}
                {currentPage < totalPages ? (
                  <Link href={pageHref(currentPage + 1)} className={secondaryButton}>
                    Next
                    <ChevronRight aria-hidden="true" className="size-4" />
                  </Link>
                ) : (
                  <span className={`${secondaryButton} pointer-events-none opacity-40`}>
                    Next
                    <ChevronRight aria-hidden="true" className="size-4" />
                  </span>
                )}
              </div>
            </nav>
          )}
        </>
      )}
    </>
  );
}

export default function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  return (
    <>
      <AdminPageHeader
        title="Products"
        description="Manage products, variants, SKUs, stock, S3 images, and Excel bulk imports."
        crumbs={[{ label: "Products" }]}
        actions={
          <Link href="/admin/products/new" className={primaryButton}>
            <Plus aria-hidden="true" className="size-4" />
            Add product
          </Link>
        }
      />
      <Suspense fallback={<AdminLoading label="Loading products" />}>
        <ProductsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
