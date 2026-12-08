"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useState } from "react";

import { sweetCategoryValues, type Category, type Product, type ProductInput } from "@/lib/admin/schemas";

import { FieldError, FormMessage, initialActionState, inputClass, labelClass, SubmitButton, Toggle, type ActionState } from "./forms";
import { ImagePicker, type LibraryImage } from "./ImagePicker";
import { Badge, Card, secondaryButton } from "./ui";

type Variant = { id: string; label: string; price: string; mrp: string; stock: string; idTouched?: boolean };
type NutritionRow = { label: string; value: string };

const SWEET_LABELS: Record<(typeof sweetCategoryValues)[number], string> = {
  chikkis: "Chikkis",
  laddus: "Laddus",
  "traditional-sweets": "Traditional Sweets",
  "jaggery-treats": "Jaggery Treats",
};

const slugifyTyping = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "")
    .slice(0, 80);

const slugifyFinal = (s: string) => slugifyTyping(s).replace(/-+$/g, "");

const variantIdFromLabel = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 30) || "default";

const skuFromSlug = (slug: string) =>
  slug ? `SGS-${slug.toUpperCase().replace(/[^A-Z0-9]+/g, "-").slice(0, 32)}` : "";

type ProductFormProps = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  product?: Product;
  prefill?: ProductInput;
  categories: Pick<Category, "categoryId" | "name">[];
  library: LibraryImage[];
  previews: Record<string, string>;
};

export function ProductForm({ action, product, prefill, categories, library, previews }: ProductFormProps) {
  const source = product ?? prefill;
  const [state, formAction, pending] = useActionState(action, initialActionState);

  const [name, setName] = useState(source?.name ?? "");
  const [slug, setSlug] = useState(source?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(source));
  const [sku, setSku] = useState(source?.sku ?? (source?.slug ? skuFromSlug(source.slug) : ""));
  const [skuTouched, setSkuTouched] = useState(Boolean(source?.sku));
  const [categoryId, setCategoryId] = useState(source?.categoryId ?? "");
  const [shortDescription, setShortDescription] = useState(source?.shortDescription ?? "");
  const [description, setDescription] = useState(source?.description ?? "");
  const [images, setImages] = useState<string[]>(source?.images ?? []);
  const [fallbackImageUrl, setFallbackImageUrl] = useState(source?.fallbackImageUrl ?? "");
  const [variants, setVariants] = useState<Variant[]>(
    source?.variants.map((v) => ({
      id: v.id,
      label: v.label,
      price: String(v.price),
      mrp: v.mrp?.toString() ?? "",
      stock: v.stock?.toString() ?? "",
      idTouched: true,
    })) ?? [{ id: "default", label: "", price: "", mrp: "", stock: "", idTouched: false }],
  );
  const [ingredients, setIngredients] = useState(source?.ingredients ?? "");
  const [storage, setStorage] = useState(source?.storage ?? "");
  const [tagsText, setTagsText] = useState((source?.tags ?? []).join(", "));
  const [sweetCategories, setSweetCategories] = useState<ProductInput["sweetCategories"]>(source?.sweetCategories ?? []);
  const [nutrition, setNutrition] = useState<NutritionRow[]>(source?.nutrition ?? []);
  const [availability, setAvailability] = useState<ProductInput["availability"]>(source?.availability ?? "in_stock");
  const [badge, setBadge] = useState(source?.badge ?? "");
  const [displayOrder, setDisplayOrder] = useState(String(source?.displayOrder ?? 100));
  const [flags, setFlags] = useState({
    visible: source?.visible ?? true,
    isBestseller: source?.isBestseller ?? false,
    isFeatured: source?.isFeatured ?? false,
  });

  const updateVariant = (i: number, patch: Partial<Variant>) =>
    setVariants((vs) => vs.map((v, j) => (j === i ? { ...v, ...patch } : v)));

  const buildPayload = () => {
    const cleanSlug = slugifyFinal(slug);
    const parsedTags = tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 15);
    const cleanNutrition = nutrition.filter((n) => n.label.trim() && n.value.trim());

    const data = {
      name: name.trim(),
      slug: cleanSlug,
      sku: sku.trim() || undefined,
      shortDescription: shortDescription.trim() || undefined,
      description: description.trim(),
      categoryId,
      variants: variants.map((v) => ({
        id: slugifyFinal(v.id) || "default",
        label: v.label.trim(),
        price: v.price.trim(),
        mrp: v.mrp.trim(),
        stock: v.stock.trim(),
      })),
      images,
      fallbackImageUrl: fallbackImageUrl || undefined,
      badge: badge.trim() || undefined,
      ingredients: ingredients.trim() || undefined,
      storage: storage.trim() || undefined,
      tags: parsedTags,
      sweetCategories,
      nutrition: cleanNutrition,
      availability,
      displayOrder: Number(displayOrder) || 0,
      ...flags,
    };
    return JSON.stringify({ productId: product?.productId, version: product?.version, data });
  };

  const err = (k: string) => state.errors?.[k];
  const errorEntries = Object.entries(state.errors ?? {});

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData();
        fd.set("payload", buildPayload());
        startTransition(() => formAction(fd));
      }}
      className="space-y-5"
      noValidate
      aria-busy={pending || undefined}
    >
      <FormMessage state={state} />

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card>
            <h2 className="mb-4 font-display text-[1.3rem] font-bold text-burgundy">Details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="name" className={labelClass}>
                  Product name *
                </label>
                <input
                  id="name"
                  value={name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setName(nextName);
                    if (!slugTouched) {
                      const nextSlug = slugifyFinal(nextName);
                      setSlug(nextSlug);
                      if (!skuTouched) setSku(skuFromSlug(nextSlug));
                    }
                  }}
                  aria-invalid={!!err("name") || undefined}
                  className={inputClass}
                />
                <FieldError state={state} name="name" />
              </div>

              <div>
                <label htmlFor="slug" className={labelClass}>
                  URL slug *
                </label>
                <input
                  id="slug"
                  value={slug}
                  onChange={(e) => {
                    const next = slugifyTyping(e.target.value);
                    setSlug(next);
                    setSlugTouched(true);
                    if (!skuTouched) setSku(skuFromSlug(slugifyFinal(next)));
                  }}
                  onBlur={() => setSlug((s) => slugifyFinal(s))}
                  aria-invalid={!!err("slug") || undefined}
                  aria-describedby="slug-hint"
                  className={inputClass}
                />
                <p id="slug-hint" className="mt-1 font-sans text-xs text-umber">
                  /products/{slugifyFinal(slug) || "…"}
                </p>
                <FieldError state={state} name="slug" />
              </div>

              <div>
                <label htmlFor="sku" className={labelClass}>
                  SKU
                </label>
                <input
                  id="sku"
                  value={sku}
                  placeholder="e.g. SGS-TRADITIONAL-LADDUS"
                  onChange={(e) => {
                    setSku(e.target.value.toUpperCase());
                    setSkuTouched(true);
                  }}
                  aria-invalid={!!err("sku") || undefined}
                  className={`${inputClass} font-mono uppercase`}
                />
                <FieldError state={state} name="sku" />
              </div>

              <div>
                <label htmlFor="categoryId" className={labelClass}>
                  Category *
                </label>
                <select
                  id="categoryId"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  aria-invalid={!!err("categoryId") || undefined}
                  className={inputClass}
                >
                  <option value="">Select…</option>
                  {categories.map((c) => (
                    <option key={c.categoryId} value={c.categoryId}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {categories.length === 0 && <p className="mt-1 font-sans text-xs text-burgundy">Create a category first.</p>}
                <FieldError state={state} name="categoryId" />
              </div>

              <div>
                <label htmlFor="tags" className={labelClass}>
                  Product tags (comma-separated)
                </label>
                <input
                  id="tags"
                  value={tagsText}
                  placeholder="e.g. festive, rayalaseema, jaggery"
                  onChange={(e) => setTagsText(e.target.value)}
                  className={inputClass}
                />
                <FieldError state={state} name="tags" />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="shortDescription" className={labelClass}>
                  Short description
                </label>
                <input
                  id="shortDescription"
                  value={shortDescription}
                  maxLength={280}
                  placeholder="One-line highlight shown on summaries"
                  onChange={(e) => setShortDescription(e.target.value)}
                  className={inputClass}
                />
                <FieldError state={state} name="shortDescription" />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="description" className={labelClass}>
                  Full description
                </label>
                <textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  className={`${inputClass} h-auto py-2`}
                />
                <FieldError state={state} name="description" />
              </div>
            </div>
          </Card>

          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-[1.3rem] font-bold text-burgundy">Sizes &amp; prices</h2>
              <button
                type="button"
                onClick={() =>
                  setVariants((vs) => [...vs, { id: `size-${vs.length + 1}`, label: "", price: "", mrp: "", stock: "", idTouched: false }])
                }
                disabled={variants.length >= 12}
                className={secondaryButton}
              >
                <Plus aria-hidden="true" className="size-4" />
                Add size
              </button>
            </div>
            <FieldError state={state} name="variants" />
            <div className="space-y-3">
              {variants.map((v, i) => (
                <fieldset
                  key={i}
                  className="grid grid-cols-2 gap-2 rounded-xl border border-gold/25 p-3 sm:grid-cols-[1.2fr_1fr_1fr_1fr_1fr_auto]"
                >
                  <legend className="sr-only">Size {i + 1}</legend>
                  <div>
                    <label htmlFor={`v${i}-label`} className={labelClass}>
                      Size / Weight *
                    </label>
                    <input
                      id={`v${i}-label`}
                      value={v.label}
                      placeholder="250 g"
                      onChange={(e) => {
                        const lbl = e.target.value;
                        updateVariant(i, {
                          label: lbl,
                          ...(v.idTouched ? {} : { id: variantIdFromLabel(lbl) }),
                        });
                      }}
                      aria-invalid={!!err(`variants.${i}.label`) || undefined}
                      className={inputClass}
                    />
                    <FieldError state={state} name={`variants.${i}.label`} />
                  </div>
                  <div>
                    <label htmlFor={`v${i}-id`} className={labelClass}>
                      Size ID
                    </label>
                    <input
                      id={`v${i}-id`}
                      value={v.id}
                      placeholder="250g"
                      onChange={(e) => updateVariant(i, { id: slugifyTyping(e.target.value), idTouched: true })}
                      aria-invalid={!!err(`variants.${i}.id`) || undefined}
                      className={inputClass}
                    />
                    <FieldError state={state} name={`variants.${i}.id`} />
                  </div>
                  <div>
                    <label htmlFor={`v${i}-price`} className={labelClass}>
                      Selling ₹ *
                    </label>
                    <input
                      id={`v${i}-price`}
                      value={v.price}
                      placeholder="269"
                      inputMode="numeric"
                      onChange={(e) => updateVariant(i, { price: e.target.value })}
                      aria-invalid={!!err(`variants.${i}.price`) || undefined}
                      className={inputClass}
                    />
                    <FieldError state={state} name={`variants.${i}.price`} />
                  </div>
                  <div>
                    <label htmlFor={`v${i}-mrp`} className={labelClass}>
                      MRP ₹
                    </label>
                    <input
                      id={`v${i}-mrp`}
                      value={v.mrp}
                      placeholder="299"
                      inputMode="numeric"
                      onChange={(e) => updateVariant(i, { mrp: e.target.value })}
                      aria-invalid={!!err(`variants.${i}.mrp`) || undefined}
                      className={inputClass}
                    />
                    <FieldError state={state} name={`variants.${i}.mrp`} />
                  </div>
                  <div>
                    <label htmlFor={`v${i}-stock`} className={labelClass}>
                      Stock
                    </label>
                    <input
                      id={`v${i}-stock`}
                      value={v.stock}
                      placeholder="units"
                      inputMode="numeric"
                      onChange={(e) => updateVariant(i, { stock: e.target.value })}
                      aria-invalid={!!err(`variants.${i}.stock`) || undefined}
                      className={inputClass}
                    />
                    <FieldError state={state} name={`variants.${i}.stock`} />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => setVariants((vs) => vs.filter((_, j) => j !== i))}
                      disabled={variants.length === 1}
                      aria-label={`Remove size ${i + 1}`}
                      className="grid size-11 place-items-center rounded-xl text-burgundy hover:bg-[#fde8e6] disabled:opacity-30"
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                    </button>
                  </div>
                </fieldset>
              ))}
            </div>
            <p className="mt-2 font-sans text-xs text-umber">
              “MRP” is the crossed-out price; discount % is calculated automatically. Leave stock empty if not tracked.
            </p>
          </Card>

          <Card>
            <h2 className="mb-4 font-display text-[1.3rem] font-bold text-burgundy">Images</h2>
            <ImagePicker
              label="Product images"
              folder="products"
              value={images}
              onChange={setImages}
              previews={previews}
              library={library}
              max={8}
            />
            <FieldError state={state} name="images" />
            {fallbackImageUrl && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-gold/30 bg-cream/40 p-3">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- built-in static illustration preview */}
                  <img src={fallbackImageUrl} alt="Built-in illustration" className="size-12 rounded-lg border border-gold/30 bg-ivory object-cover" />
                  <div className="font-sans text-xs">
                    <p className="font-semibold text-ink">Built-in fallback illustration</p>
                    <p className="text-umber">Used on storefront until S3 photos are uploaded above ({fallbackImageUrl}).</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFallbackImageUrl("")}
                  className="font-sans text-xs font-semibold text-burgundy hover:underline"
                >
                  Clear fallback
                </button>
              </div>
            )}
          </Card>

          <Card>
            <h2 className="mb-1 font-display text-[1.3rem] font-bold text-burgundy">Product information &amp; nutrition</h2>
            <p className="mb-4 font-sans text-xs text-umber">Only enter confirmed information. Empty fields are hidden on the storefront.</p>
            <div className="grid gap-4">
              <div>
                <label htmlFor="ingredients" className={labelClass}>
                  Ingredients (comma or newline separated)
                </label>
                <textarea
                  id="ingredients"
                  value={ingredients}
                  onChange={(e) => setIngredients(e.target.value)}
                  rows={2}
                  className={`${inputClass} h-auto py-2`}
                />
              </div>
              <div>
                <label htmlFor="storage" className={labelClass}>
                  Storage instructions
                </label>
                <textarea
                  id="storage"
                  value={storage}
                  onChange={(e) => setStorage(e.target.value)}
                  rows={2}
                  className={`${inputClass} h-auto py-2`}
                />
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className={labelClass}>Nutrition facts (optional)</span>
                  <button
                    type="button"
                    onClick={() => setNutrition((rows) => [...rows, { label: "", value: "" }])}
                    disabled={nutrition.length >= 12}
                    className={secondaryButton}
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    Add nutrition row
                  </button>
                </div>
                {nutrition.length > 0 && (
                  <ul className="space-y-2">
                    {nutrition.map((row, idx) => (
                      <li key={idx} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                        <input
                          aria-label={`Nutrition label ${idx + 1}`}
                          placeholder="Energy (per 100 g)"
                          value={row.label}
                          onChange={(e) =>
                            setNutrition((rows) => rows.map((r, j) => (j === idx ? { ...r, label: e.target.value } : r)))
                          }
                          className={inputClass}
                        />
                        <input
                          aria-label={`Nutrition value ${idx + 1}`}
                          placeholder="450 kcal"
                          value={row.value}
                          onChange={(e) =>
                            setNutrition((rows) => rows.map((r, j) => (j === idx ? { ...r, value: e.target.value } : r)))
                          }
                          className={inputClass}
                        />
                        <button
                          type="button"
                          onClick={() => setNutrition((rows) => rows.filter((_, j) => j !== idx))}
                          aria-label={`Remove nutrition row ${idx + 1}`}
                          className="grid size-11 place-items-center rounded-xl text-burgundy hover:bg-[#fde8e6]"
                        >
                          <Trash2 aria-hidden="true" className="size-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <h2 className="mb-3 font-display text-[1.3rem] font-bold text-burgundy">Status</h2>
            <label htmlFor="availability" className={labelClass}>
              Stock status
            </label>
            <select
              id="availability"
              value={availability}
              onChange={(e) => setAvailability(e.target.value as ProductInput["availability"])}
              className={inputClass}
            >
              <option value="in_stock">In stock</option>
              <option value="low_stock">Low stock</option>
              <option value="out_of_stock">Out of stock</option>
            </select>
            <div className="mt-3">
              <Toggle label="Active & visible on storefront" checked={flags.visible} onChange={(v) => setFlags((f) => ({ ...f, visible: v }))} />
              <Toggle label="Bestseller" checked={flags.isBestseller} onChange={(v) => setFlags((f) => ({ ...f, isBestseller: v }))} />
              <Toggle label="Featured" checked={flags.isFeatured} onChange={(v) => setFlags((f) => ({ ...f, isFeatured: v }))} />
            </div>
          </Card>

          <Card>
            <h2 className="mb-2 font-display text-[1.2rem] font-bold text-burgundy">Sweets &amp; Chikkis filters</h2>
            <p className="mb-2 font-sans text-xs text-umber">Assign filter tabs if this product appears in the Sweets &amp; Chikkis section.</p>
            <div className="space-y-1">
              {sweetCategoryValues.map((val) => (
                <Toggle
                  key={val}
                  label={SWEET_LABELS[val]}
                  checked={sweetCategories.includes(val)}
                  onChange={(checked) =>
                    setSweetCategories((prev) => (checked ? [...prev, val] : prev.filter((x) => x !== val)))
                  }
                />
              ))}
            </div>
          </Card>

          <Card>
            <label htmlFor="badge" className={labelClass}>
              Badge (optional)
            </label>
            <input
              id="badge"
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              placeholder="e.g. Traditional Favourite"
              className={inputClass}
            />
            <label htmlFor="displayOrder" className={`${labelClass} mt-3`}>
              Display order
            </label>
            <input
              id="displayOrder"
              type="number"
              min={0}
              value={displayOrder}
              onChange={(e) => setDisplayOrder(e.target.value)}
              className={inputClass}
            />
            <p className="mt-1 font-sans text-xs text-umber">Lower numbers appear first.</p>
          </Card>

          {prefill && !product && (
            <Badge tone="info">Prefilled from built-in storefront product</Badge>
          )}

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

          <div className="flex flex-wrap gap-2">
            <SubmitButton pending={pending}>{product ? "Save changes" : "Create product"}</SubmitButton>
            <Link href="/admin/products" className={secondaryButton}>
              Cancel
            </Link>
          </div>
        </div>
      </div>
    </form>
  );
}
