"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useMemo, useState } from "react";

import type { Combo, ComboInput } from "@/lib/admin/schemas";

import { FieldError, FormMessage, initialActionState, inputClass, labelClass, SubmitButton, Toggle, type ActionState } from "./forms";
import { ImagePicker, type LibraryImage } from "./ImagePicker";
import { Card, formatInr, secondaryButton } from "./ui";

export type ProductOption = { productId: string; name: string; price: number };

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

export function ComboForm({
  action,
  combo,
  prefill,
  products,
  library,
  previews,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  combo?: Combo;
  prefill?: ComboInput;
  products: ProductOption[];
  library: LibraryImage[];
  previews: Record<string, string>;
}) {
  const initial = combo ?? prefill;
  const [state, formAction, pending] = useActionState(action, initialActionState);
  const [name, setName] = useState(initial?.name ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(combo || prefill));
  const [description, setDescription] = useState(initial?.description ?? "");
  const [packSize, setPackSize] = useState(initial?.packSize ?? "");
  const [items, setItems] = useState(
    initial?.items?.length ? initial.items.map((i) => ({ productId: i.productId, quantity: String(i.quantity) })) : [],
  );
  const [includedItems, setIncludedItems] = useState<Array<{ name: string; quantity: string }>>(
    initial?.includedItems?.length
      ? initial.includedItems.map((inc) => ({ name: inc.name, quantity: inc.quantity ?? "" }))
      : [{ name: "", quantity: "" }],
  );
  const [images, setImages] = useState<string[]>(initial?.images ?? []);
  const [fallbackImageUrl, setFallbackImageUrl] = useState(initial?.fallbackImageUrl ?? "");
  const [price, setPrice] = useState(initial?.price !== undefined ? String(initial.price) : "");
  const [mrp, setMrp] = useState(initial?.mrp !== undefined ? String(initial.mrp) : "");
  const [badge, setBadge] = useState(initial?.badge ?? "");
  const [availability, setAvailability] = useState<ComboInput["availability"]>(initial?.availability ?? "in_stock");
  const [displayOrder, setDisplayOrder] = useState(String(initial?.displayOrder ?? 100));
  const [flags, setFlags] = useState({ visible: initial?.visible ?? true, isFeatured: initial?.isFeatured ?? false });

  const byId = useMemo(() => new Map(products.map((p) => [p.productId, p])), [products]);
  const individualTotal = items.reduce((n, i) => n + (byId.get(i.productId)?.price ?? 0) * (Number(i.quantity) || 0), 0);
  const errorEntries = Object.entries(state.errors ?? {});

  return (
    <form
      noValidate
      aria-busy={pending || undefined}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData();
        fd.set(
          "payload",
          JSON.stringify({
            comboId: combo?.comboId,
            version: combo?.version,
            data: {
              name: name.trim(),
              slug: slug.trim(),
              description: description.trim(),
              items: items.filter((i) => i.productId).map((i) => ({ productId: i.productId, quantity: i.quantity })),
              includedItems: includedItems
                .filter((inc) => inc.name.trim())
                .map((inc) => ({ name: inc.name.trim(), quantity: inc.quantity.trim() || undefined })),
              price,
              mrp: mrp.trim() || undefined,
              packSize: packSize.trim() || undefined,
              badge: badge.trim() || undefined,
              images,
              fallbackImageUrl: fallbackImageUrl || undefined,
              availability,
              displayOrder: Number(displayOrder) || 0,
              ...flags,
            },
          }),
        );
        startTransition(() => formAction(fd));
      }}
      className="space-y-5"
    >
      <FormMessage state={state} />
      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="name" className={labelClass}>Combo name *</label>
                <input id="name" value={name} onChange={(e) => { setName(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)); }} aria-invalid={!!state.errors?.name || undefined} className={inputClass} />
                <FieldError state={state} name="name" />
              </div>
              <div>
                <label htmlFor="slug" className={labelClass}>URL slug *</label>
                <input id="slug" value={slug} onChange={(e) => { setSlug(slugify(e.target.value)); setSlugTouched(true); }} aria-invalid={!!state.errors?.slug || undefined} className={inputClass} />
                <p className="mt-1 font-sans text-xs text-umber">/combos/{slug || "…"}</p>
                <FieldError state={state} name="slug" />
              </div>
              <div>
                <label htmlFor="packSize" className={labelClass}>Pack size</label>
                <input id="packSize" value={packSize} onChange={(e) => setPackSize(e.target.value)} placeholder="e.g. 1.25 kg" className={inputClass} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="description" className={labelClass}>Description</label>
                <textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={`${inputClass} h-auto py-2`} />
              </div>
            </div>
          </Card>

          <Card>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="font-display text-[1.3rem] font-bold text-burgundy">What&rsquo;s inside (display items)</h2>
                <p className="font-sans text-xs text-umber">Shown in the storefront quick view and combo details page.</p>
              </div>
              <button type="button" onClick={() => setIncludedItems((xs) => [...xs, { name: "", quantity: "" }])} className={secondaryButton}>
                <Plus aria-hidden="true" className="size-4" />Add item
              </button>
            </div>
            <FieldError state={state} name="includedItems" />
            <ul className="space-y-2">
              {includedItems.map((inc, i) => (
                <li key={i} className="grid grid-cols-[1fr_140px_auto] items-end gap-2">
                  <div>
                    <label htmlFor={`inc-name-${i}`} className={labelClass}>Item name</label>
                    <input
                      id={`inc-name-${i}`}
                      value={inc.name}
                      onChange={(e) => setIncludedItems((xs) => xs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                      placeholder="e.g. Dry Fruit Laddu"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor={`inc-qty-${i}`} className={labelClass}>Weight / qty</label>
                    <input
                      id={`inc-qty-${i}`}
                      value={inc.quantity}
                      onChange={(e) => setIncludedItems((xs) => xs.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))}
                      placeholder="e.g. 500 g"
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setIncludedItems((xs) => xs.filter((_, j) => j !== i))}
                    disabled={includedItems.length <= 1 && items.length === 0}
                    aria-label={`Remove included item ${i + 1}`}
                    className="grid size-11 place-items-center rounded-xl text-burgundy hover:bg-[#fde8e6] disabled:opacity-30"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="font-display text-[1.3rem] font-bold text-burgundy">Linked catalog products</h2>
                <p className="font-sans text-xs text-umber">Optional links to standalone catalog products for reference savings calculation.</p>
              </div>
              <button type="button" onClick={() => setItems((xs) => [...xs, { productId: "", quantity: "1" }])} className={secondaryButton}>
                <Plus aria-hidden="true" className="size-4" />Add product
              </button>
            </div>
            <FieldError state={state} name="items" />
            {products.length === 0 ? (
              <p className="font-sans text-sm text-umber">No standalone products available to link.</p>
            ) : items.length === 0 ? (
              <p className="font-sans text-sm text-umber">No linked catalog products yet. Use &ldquo;What&rsquo;s inside&rdquo; above or click Add product.</p>
            ) : (
              <ul className="space-y-2">
                {items.map((item, i) => (
                  <li key={i} className="grid grid-cols-[1fr_90px_auto] items-end gap-2">
                    <div>
                      <label htmlFor={`item-${i}`} className={labelClass}>Product</label>
                      <select id={`item-${i}`} value={item.productId} onChange={(e) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, productId: e.target.value } : x)))} className={inputClass}>
                        <option value="">Select…</option>
                        {products.map((p) => (
                          <option key={p.productId} value={p.productId}>{p.name} ({formatInr(p.price)})</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor={`qty-${i}`} className={labelClass}>Qty</label>
                      <input id={`qty-${i}`} type="number" min={1} max={50} value={item.quantity} onChange={(e) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} className={inputClass} />
                    </div>
                    <button type="button" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))} aria-label={`Remove product row ${i + 1}`} className="grid size-11 place-items-center rounded-xl text-burgundy hover:bg-[#fde8e6]">
                      <Trash2 aria-hidden="true" className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {items.length > 0 && (
              <p className="mt-3 font-sans text-sm text-umber">
                Bought individually (first size): <strong className="text-ink">{formatInr(individualTotal)}</strong>
                {Number(price) > 0 && individualTotal > Number(price) && <> · customer saves <strong className="text-[#2f7a3d]">{formatInr(individualTotal - Number(price))}</strong></>}
              </p>
            )}
          </Card>

          <Card>
            <ImagePicker label="Combo images" folder="combos" value={images} onChange={setImages} previews={previews} library={library} max={8} />
            <FieldError state={state} name="images" />
            {fallbackImageUrl && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-gold/30 bg-cream/40 p-3">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- built-in static combo image preview */}
                  <img src={fallbackImageUrl} alt="Built-in fallback" className="size-12 rounded-lg border border-gold/30 bg-ivory object-cover" />
                  <div className="font-sans text-xs">
                    <p className="font-semibold text-ink">Built-in fallback photo</p>
                    <p className="text-umber">Used on storefront until an S3 photo is uploaded above.</p>
                  </div>
                </div>
                <button type="button" onClick={() => setFallbackImageUrl("")} className="font-sans text-xs font-semibold text-burgundy hover:underline">
                  Clear fallback
                </button>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <h2 className="mb-3 font-display text-[1.3rem] font-bold text-burgundy">Pricing</h2>
            <label htmlFor="price" className={labelClass}>Combo price ₹ *</label>
            <input id="price" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={!!state.errors?.price || undefined} className={inputClass} />
            <FieldError state={state} name="price" />
            <label htmlFor="mrp" className={`${labelClass} mt-3`}>Original price ₹</label>
            <input id="mrp" inputMode="numeric" value={mrp} onChange={(e) => setMrp(e.target.value)} aria-invalid={!!state.errors?.mrp || undefined} className={inputClass} />
            <FieldError state={state} name="mrp" />
          </Card>
          <Card>
            <label htmlFor="availability" className={labelClass}>Availability</label>
            <select id="availability" value={availability} onChange={(e) => setAvailability(e.target.value as ComboInput["availability"])} className={inputClass}>
              <option value="in_stock">In stock</option>
              <option value="low_stock">Low stock</option>
              <option value="out_of_stock">Out of stock</option>
            </select>
            <div className="mt-2">
              <Toggle label="Visible on storefront" checked={flags.visible} onChange={(v) => setFlags((f) => ({ ...f, visible: v }))} />
              <Toggle label="Featured" checked={flags.isFeatured} onChange={(v) => setFlags((f) => ({ ...f, isFeatured: v }))} />
            </div>
            <label htmlFor="badge" className={`${labelClass} mt-2`}>Badge</label>
            <input id="badge" value={badge} onChange={(e) => setBadge(e.target.value)} placeholder="e.g. Family Pack" className={inputClass} />
            <label htmlFor="displayOrder" className={`${labelClass} mt-3`}>Display order</label>
            <input id="displayOrder" type="number" min={0} value={displayOrder} onChange={(e) => setDisplayOrder(e.target.value)} className={inputClass} />
          </Card>
          {errorEntries.length > 0 && (
            <div role="alert" className="rounded-xl bg-[#fde8e6] p-3 font-sans text-xs text-burgundy">
              <p className="font-semibold">Please fix {errorEntries.length} validation issue(s):</p>
              <ul className="mt-1 list-disc pl-4">
                {errorEntries.map(([field, msg]) => (
                  <li key={field}>
                    {field}: {msg}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex gap-2">
            <SubmitButton pending={pending}>{combo ? "Save changes" : "Create combo"}</SubmitButton>
            <Link href="/admin/combos" className={secondaryButton}>Cancel</Link>
          </div>
        </div>
      </div>
    </form>
  );
}
