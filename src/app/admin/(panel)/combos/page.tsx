import { Eye, EyeOff, Pencil, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ConfirmSubmit } from "@/components/admin/forms";
import { AdminLoading, AdminPageHeader, Badge, EmptyState, ErrorState, Flash, formatInr, matchesQ, primaryButton, TableWrap, td, th } from "@/components/admin/ui";
import { previewsFor } from "@/lib/server/admin-data";
import { requireAdmin } from "@/lib/server/auth";
import { load } from "@/lib/server/load";
import { listCombos, listProducts } from "@/lib/server/repo/catalog";
import { readDoc } from "@/lib/server/repo/documents";
import { mergeCombosForAdmin } from "@/lib/storefront/catalog-merge";

import { importBuiltInStorefrontCombos, removeCombo, removeStaticFallbackCombo, toggleComboVisibility } from "./actions";

export const metadata: Metadata = { title: "Combos" };

async function CombosContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin("/admin/combos");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : undefined;
  const res = await load(async () => {
    const [dynamoCombos, products, settingsDoc] = await Promise.all([
      listCombos(),
      listProducts(),
      readDoc("settings"),
    ]);
    const merged = mergeCombosForAdmin(dynamoCombos, settingsDoc.data?.suppressedStaticComboSlugs ?? []);
    const previews = await previewsFor(merged.map((c) => c.images[0]));
    return { merged, products, previews };
  });
  if (!res.ok) return <ErrorState {...res} />;
  const { merged: combos, products, previews } = res.data;
  const names = new Map(products.map((p) => [p.productId, p.name]));
  const staticCount = combos.filter((c) => c.source === "static").length;
  const rows = combos.filter((c) =>
    matchesQ(
      q,
      c.name,
      c.slug,
      ...c.items.map((i) => names.get(i.productId)),
      ...c.includedItems.map((i) => i.name),
    ),
  );

  return (
    <>
      <Flash params={params} />
      {staticCount > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/50 bg-gold-pale/65 px-4 py-3">
          <p className="font-sans text-sm text-ink">
            <strong>{staticCount} built-in storefront combo{staticCount === 1 ? " is" : "s are"}</strong> not yet saved in DynamoDB.
          </p>
          <ConfirmSubmit
            action={importBuiltInStorefrontCombos}
            label="Import storefront combos"
            title="Import missing storefront combos?"
            description="Creates missing built-in combos with their descriptions, included items, and fallback photos. Existing DynamoDB combos are never overwritten."
            hidden={{}}
            confirmLabel="Import"
            icon="import"
          />
        </div>
      )}

      {combos.length === 0 ? (
        <EmptyState
          title="No combos yet"
          text="Import the 6 built-in storefront combos or bundle products into gift boxes and family packs."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <ConfirmSubmit
                action={importBuiltInStorefrontCombos}
                label="Import storefront combos"
                title="Import built-in combos?"
                description="Creates missing built-in combos in DynamoDB without touching existing records."
                hidden={{}}
                confirmLabel="Import"
                icon="import"
              />
              <Link href="/admin/combos/new" className={primaryButton}>
                <Plus aria-hidden="true" className="size-4" />
                Add combo
              </Link>
            </div>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState title="No combos match" />
      ) : (
        <TableWrap label="Combos">
          <thead>
            <tr>
              <th scope="col" className={th}>Combo</th>
              <th scope="col" className={th}>Contents</th>
              <th scope="col" className={th}>Price</th>
              <th scope="col" className={th}>Status</th>
              <th scope="col" className={`${th} text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const editHref = c.source === "dynamodb" ? `/admin/combos/${c.comboId}` : `/admin/combos/new?fromStatic=${encodeURIComponent(c.slug)}`;
              const thumb = (c.images[0] ? previews[c.images[0]] : undefined) ?? c.fallbackImageUrl;
              const contentSummary =
                c.includedItems.length > 0
                  ? c.includedItems.map((inc) => (inc.quantity ? `${inc.name} (${inc.quantity})` : inc.name))
                  : c.items.map((i) => `${names.get(i.productId) ?? "Unknown product"} × ${i.quantity}`);

              return (
                <tr key={c.comboId ?? c.slug} className="hover:bg-cream/40">
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      {thumb ? (
                        /* eslint-disable-next-line @next/next/no-img-element -- admin thumbnail from signed S3 or static asset */
                        <img src={thumb} alt={c.name} loading="lazy" decoding="async" className="size-10 shrink-0 rounded-lg border border-gold/30 bg-ivory object-cover" />
                      ) : (
                        <div className="grid size-10 shrink-0 place-items-center rounded-lg border border-gold/30 bg-cream/60 font-display text-xs text-umber">
                          Cmb
                        </div>
                      )}
                      <div>
                        <Link href={editHref} className="font-semibold hover:text-burgundy hover:underline">
                          {c.name}
                        </Link>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-umber">
                          <span>/{c.slug}</span>
                          {c.packSize && <span>· {c.packSize}</span>}
                          {c.source === "static" && <Badge tone="warn">Built-in fallback</Badge>}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className={`${td} text-xs`}>
                    {contentSummary.slice(0, 4).map((line, idx) => (
                      <div key={idx}>{line}</div>
                    ))}
                    {contentSummary.length > 4 && <div className="text-umber">+{contentSummary.length - 4} more</div>}
                  </td>
                  <td className={td}>
                    {formatInr(c.price)}
                    {c.mrp && c.mrp > c.price ? <div className="text-xs text-umber line-through">{formatInr(c.mrp)}</div> : null}
                  </td>
                  <td className={td}>
                    <div className="flex flex-wrap gap-1">
                      {c.visible ? <Badge tone="good">Visible</Badge> : <Badge>Hidden</Badge>}
                      {c.isFeatured && <Badge tone="info">Featured</Badge>}
                      {c.availability !== "in_stock" && (
                        <Badge tone={c.availability === "out_of_stock" ? "bad" : "warn"}>
                          {c.availability === "out_of_stock" ? "Out of stock" : "Low stock"}
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td className={`${td} text-right`}>
                    <div className="flex justify-end gap-1">
                      {c.source === "dynamodb" && c.comboId && (
                        <form action={toggleComboVisibility}>
                          <input type="hidden" name="id" value={c.comboId} />
                          <button
                            type="submit"
                            aria-label={c.visible ? `Hide ${c.name}` : `Show ${c.name}`}
                            title={c.visible ? "Hide from storefront" : "Show on storefront"}
                            className="grid size-10 place-items-center rounded-xl text-burgundy hover:bg-gold-pale"
                          >
                            {c.visible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
                          </button>
                        </form>
                      )}
                      <Link href={editHref} aria-label={`Edit ${c.name}`} className="grid size-10 place-items-center rounded-xl text-burgundy hover:bg-gold-pale">
                        <Pencil aria-hidden="true" className="size-4" />
                      </Link>
                      {c.source === "dynamodb" && c.comboId && c.version !== undefined ? (
                        <ConfirmSubmit
                          compact
                          action={removeCombo}
                          label={`Delete ${c.name}`}
                          title={`Delete “${c.name}”?`}
                          description="This permanently removes the combo. The products inside it are not affected."
                          hidden={{ id: c.comboId, version: c.version }}
                        />
                      ) : (
                        <ConfirmSubmit
                          compact
                          action={removeStaticFallbackCombo}
                          label={`Hide ${c.name}`}
                          title={`Remove “${c.name}” from storefront?`}
                          description="Hides this built-in fallback combo so it no longer appears on the storefront."
                          hidden={{ slug: c.slug }}
                        />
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

export default function CombosPage({ searchParams }: PageProps<"/admin/combos">) {
  return (
    <>
      <AdminPageHeader
        title="Combos"
        description="Gift boxes, family packs and value bundles built from your products."
        crumbs={[{ label: "Combos" }]}
        actions={
          <Link href="/admin/combos/new" className={primaryButton}>
            <Plus aria-hidden="true" className="size-4" />
            Add combo
          </Link>
        }
      />
      <Suspense fallback={<AdminLoading label="Loading combos" />}>
        <CombosContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
