import "server-only";

import { randomBytes } from "node:crypto";

import { categories as storefrontCategories } from "@/content/categories";
import { featuredCombos } from "@/content/combos";
import { DEFAULT_STORE_SETTINGS } from "@/lib/admin/defaults";
import {
  categoryInput,
  type Category,
  type CategoryInput,
  type Combo,
  type ComboInput,
  type Order,
  type OrderTimelineEntry,
  type Product,
  type ProductInput,
} from "@/lib/admin/schemas";
import {
  getStaticStorefrontCategoryInputs,
  getStaticStorefrontComboInputs,
  getStaticStorefrontProductInputs,
} from "@/lib/admin/static-catalog-seed";
import { manualPaymentChangeError } from "@/lib/admin/payment-rules";
import { paymentStatusLabels } from "@/lib/admin/schemas";
import { catalogProducts } from "@/lib/catalog";

import { tables } from "../aws";
import { ConflictError, createItem, deleteItem, getItem, replaceItem, scanAll } from "./dynamo";
import { readDoc, writeDoc } from "./documents";

const now = () => new Date().toISOString();
const newId = (prefix: string) => `${prefix}_${randomBytes(8).toString("hex")}`;
const staticProductSlugs = new Set(catalogProducts.map((p) => p.slug));
const staticCategorySlugs = new Set<string>(storefrontCategories.map((c) => c.slug));
const staticComboSlugs = new Set(featuredCombos.map((c) => c.slug));

async function updateSuppressionList(
  field: "suppressedStaticSlugs" | "suppressedStaticCategorySlugs" | "suppressedStaticComboSlugs",
  slug: string,
  suppress: boolean,
) {
  const { data, etag } = await readDoc("settings");
  const base = data ?? DEFAULT_STORE_SETTINGS;
  const current = new Set(base[field] ?? []);
  if (suppress && current.has(slug)) return;
  if (!suppress && !current.has(slug)) return;
  if (suppress) current.add(slug);
  else current.delete(slug);
  await writeDoc("settings", { ...base, [field]: [...current] }, etag);
}

export async function updateStaticSlugSuppression(slug: string, suppress: boolean) {
  if (!staticProductSlugs.has(slug)) return;
  await updateSuppressionList("suppressedStaticSlugs", slug, suppress);
}

export async function updateStaticCategorySlugSuppression(slug: string, suppress: boolean) {
  if (!staticCategorySlugs.has(slug)) return;
  await updateSuppressionList("suppressedStaticCategorySlugs", slug, suppress);
}

export async function updateStaticComboSlugSuppression(slug: string, suppress: boolean) {
  if (!staticComboSlugs.has(slug)) return;
  await updateSuppressionList("suppressedStaticComboSlugs", slug, suppress);
}

// ---------------------------------------------------------------- categories
export const listCategories = async () =>
  (await scanAll<Category>(tables().categories)).sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
export const getCategory = (id: string) => getItem<Category>(tables().categories, { categoryId: id });

export async function createCategory(input: CategoryInput) {
  const t = now();
  await createItem(tables().categories, "categoryId", { ...input, createdAt: t, updatedAt: t, version: 1 });
  await updateStaticCategorySlugSuppression(input.categoryId, false);
}
export async function updateCategory(input: CategoryInput, expectedVersion: number) {
  const existing = await getCategory(input.categoryId);
  if (!existing) throw new ConflictError("This category no longer exists.");
  await replaceItem(tables().categories, "categoryId", { ...existing, ...input, updatedAt: now(), version: existing.version }, expectedVersion);
  await updateStaticCategorySlugSuppression(input.categoryId, false);
}
export async function deleteCategory(id: string, expectedVersion: number) {
  const inUse = (await listProducts()).filter((p) => p.categoryId === id);
  if (inUse.length) throw new ConflictError(`Cannot delete: ${inUse.length} product(s) use this category. Move them first.`);
  await deleteItem(tables().categories, { categoryId: id }, expectedVersion);
  await updateStaticCategorySlugSuppression(id, true);
}

export async function ensureStorefrontCategories(): Promise<{ created: number; skipped: number }> {
  const existing = new Set((await listCategories()).map((c) => c.categoryId));
  let created = 0;
  let skipped = 0;
  for (const seed of getStaticStorefrontCategoryInputs()) {
    if (existing.has(seed.categoryId)) {
      skipped++;
      continue;
    }
    await createCategory(categoryInput.parse(seed));
    created++;
  }
  return { created, skipped };
}

// ---------------------------------------------------------------- products
export const listProducts = async () =>
  (await scanAll<Product>(tables().products)).sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
export const getProduct = (id: string) => getItem<Product>(tables().products, { productId: id });

async function assertUniqueSlug(list: { slug: string; id: string }[], slug: string, selfId?: string) {
  if (list.some((x) => x.slug === slug && x.id !== selfId)) throw new ConflictError(`The slug “${slug}” is already used.`);
}

async function assertUniqueSku(list: { sku?: string; id: string }[], sku?: string, selfId?: string) {
  if (!sku) return;
  const normalized = sku.trim().toUpperCase();
  if (list.some((x) => x.sku?.trim().toUpperCase() === normalized && x.id !== selfId)) {
    throw new ConflictError(`The SKU “${normalized}” is already used.`);
  }
}

export async function createProduct(input: ProductInput) {
  const all = await listProducts();
  await assertUniqueSlug(all.map((p) => ({ slug: p.slug, id: p.productId })), input.slug);
  await assertUniqueSku(all.map((p) => ({ sku: p.sku, id: p.productId })), input.sku);
  const productId = newId("prd");
  const t = now();
  await createItem(tables().products, "productId", { ...input, productId, createdAt: t, updatedAt: t, version: 1 });
  await updateStaticSlugSuppression(input.slug, false);
  return productId;
}

export async function updateProduct(productId: string, input: ProductInput, expectedVersion: number) {
  const existing = await getProduct(productId);
  if (!existing) throw new ConflictError("This product no longer exists.");
  const all = await listProducts();
  await assertUniqueSlug(all.map((p) => ({ slug: p.slug, id: p.productId })), input.slug, productId);
  await assertUniqueSku(all.map((p) => ({ sku: p.sku, id: p.productId })), input.sku, productId);
  await replaceItem(
    tables().products,
    "productId",
    { ...existing, ...input, productId, updatedAt: now(), version: existing.version },
    expectedVersion,
  );
  await updateStaticSlugSuppression(input.slug, false);
}

export async function deleteProduct(productId: string, expectedVersion: number) {
  const existing = await getProduct(productId);
  if (!existing) throw new ConflictError("This product no longer exists.");
  const combos = (await listCombos()).filter((c) => c.items.some((i) => i.productId === productId));
  if (combos.length) throw new ConflictError(`Cannot delete: used in ${combos.length} combo(s): ${combos.map((c) => c.name).join(", ")}.`);
  await deleteItem(tables().products, { productId }, expectedVersion);
  await updateStaticSlugSuppression(existing.slug, true);
}

export async function importStorefrontProducts(): Promise<{ created: number; skipped: number; categoriesCreated: number }> {
  const { created: categoriesCreated } = await ensureStorefrontCategories();
  const existing = await listProducts();
  const existingSlugs = new Set(existing.map((p) => p.slug));
  const existingSkus = new Set(existing.map((p) => p.sku?.trim().toUpperCase()).filter(Boolean));
  const seeds = getStaticStorefrontProductInputs();

  let created = 0;
  let skipped = 0;
  for (const seed of seeds) {
    if (existingSlugs.has(seed.slug) || (seed.sku && existingSkus.has(seed.sku.toUpperCase()))) {
      skipped++;
      continue;
    }
    const productId = newId("prd");
    const t = now();
    await createItem(tables().products, "productId", { ...seed, productId, createdAt: t, updatedAt: t, version: 1 });
    await updateStaticSlugSuppression(seed.slug, false);
    existingSlugs.add(seed.slug);
    if (seed.sku) existingSkus.add(seed.sku.toUpperCase());
    created++;
  }
  return { created, skipped, categoriesCreated };
}

// ---------------------------------------------------------------- combos
export const listCombos = async () =>
  (await scanAll<Combo>(tables().combos)).sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
export const getCombo = (id: string) => getItem<Combo>(tables().combos, { comboId: id });

async function assertProductsExist(input: ComboInput) {
  if (!input.items.length) return;
  const ids = new Set((await listProducts()).map((p) => p.productId));
  const missing = input.items.filter((i) => !ids.has(i.productId));
  if (missing.length) throw new ConflictError("One or more selected products no longer exist.");
}

export async function createCombo(input: ComboInput) {
  await assertProductsExist(input);
  const all = await listCombos();
  await assertUniqueSlug(all.map((c) => ({ slug: c.slug, id: c.comboId })), input.slug);
  const comboId = newId("cmb");
  const t = now();
  await createItem(tables().combos, "comboId", { ...input, comboId, createdAt: t, updatedAt: t, version: 1 });
  await updateStaticComboSlugSuppression(input.slug, false);
  return comboId;
}
export async function updateCombo(comboId: string, input: ComboInput, expectedVersion: number) {
  const existing = await getCombo(comboId);
  if (!existing) throw new ConflictError("This combo no longer exists.");
  await assertProductsExist(input);
  const all = await listCombos();
  await assertUniqueSlug(all.map((c) => ({ slug: c.slug, id: c.comboId })), input.slug, comboId);
  await replaceItem(tables().combos, "comboId", { ...existing, ...input, comboId, updatedAt: now(), version: existing.version }, expectedVersion);
  await updateStaticComboSlugSuppression(input.slug, false);
}
export async function deleteCombo(comboId: string, expectedVersion: number) {
  const existing = await getCombo(comboId);
  if (!existing) throw new ConflictError("This combo no longer exists.");
  await deleteItem(tables().combos, { comboId }, expectedVersion);
  await updateStaticComboSlugSuppression(existing.slug, true);
}

export async function importStorefrontCombos(): Promise<{ created: number; skipped: number }> {
  const [dynamoProducts, existingCombos] = await Promise.all([listProducts(), listCombos()]);
  const existingSlugs = new Set(existingCombos.map((c) => c.slug));
  const seeds = getStaticStorefrontComboInputs(dynamoProducts);

  let created = 0;
  let skipped = 0;
  for (const seed of seeds) {
    if (existingSlugs.has(seed.slug)) {
      skipped++;
      continue;
    }
    const comboId = newId("cmb");
    const t = now();
    await createItem(tables().combos, "comboId", { ...seed, comboId, createdAt: t, updatedAt: t, version: 1 });
    await updateStaticComboSlugSuppression(seed.slug, false);
    existingSlugs.add(seed.slug);
    created++;
  }
  return { created, skipped };
}

export async function importFullStorefrontCatalog() {
  const categories = await ensureStorefrontCategories();
  const products = await importStorefrontProducts();
  const combos = await importStorefrontCombos();
  return {
    categories,
    products: { created: products.created, skipped: products.skipped },
    combos,
  };
}

// ---------------------------------------------------------------- orders
export const listOrders = async () =>
  (await scanAll<Order>(tables().orders, 10000)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
/** What order lists and the dashboard need: everything except line items and the timeline. */
export type OrderSummary = Pick<Order, "orderId" | "createdAt" | "updatedAt" | "status" | "payment" | "customer" | "shipping" | "totals">;
const ORDER_SUMMARY_ATTRIBUTES = ["orderId", "createdAt", "updatedAt", "status", "payment", "customer", "shipping", "totals"] as const;
/** Lightweight order list (projected scan): skips items and the payment timeline, which only the order page needs. */
export const listOrderSummaries = async () =>
  (await scanAll<OrderSummary>(tables().orders, 10000, ORDER_SUMMARY_ATTRIBUTES)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
export const getOrder = (id: string) => getItem<Order>(tables().orders, { orderId: id });

/** Status / payment update with an appended timeline entry (optimistic locking). */
export async function updateOrder(
  orderId: string,
  patch: { status: Order["status"]; paymentStatus: Order["payment"]["status"]; paymentReference?: string; note?: string },
  expectedVersion: number,
  by: string,
) {
  const existing = await getOrder(orderId);
  if (!existing) throw new ConflictError("This order no longer exists.");
  if (patch.paymentStatus !== existing.payment.status) {
    const err = manualPaymentChangeError(existing, patch.paymentStatus);
    if (err) throw new ConflictError(err);
  }
  // Razorpay orders keep the gateway payment id as their reference; it is not editable.
  const reference = existing.payment.gateway === "razorpay" ? existing.payment.reference : patch.paymentReference;
  const at = now();
  const entries: OrderTimelineEntry[] = [];
  if (patch.status !== existing.status) {
    entries.push({ at, by, source: "admin", type: "order_status_updated", status: patch.status, note: `Order status changed from ${existing.status} to ${patch.status}.` });
  }
  if (patch.paymentStatus !== existing.payment.status) {
    entries.push({
      at,
      by,
      source: "admin",
      type: patch.paymentStatus === "refund_pending" ? "refund_initiated" : patch.paymentStatus === "refunded" ? "refund_completed" : "admin_action",
      payment: patch.paymentStatus,
      note: `Payment status set manually: ${paymentStatusLabels[existing.payment.status]} → ${paymentStatusLabels[patch.paymentStatus]}.`,
    });
  }
  if (reference !== existing.payment.reference) {
    entries.push({ at, by, source: "admin", type: "admin_action", ref: reference, note: `Payment reference ${reference ? `set to ${reference}` : "cleared"}.` });
  }
  if (patch.note) entries.push({ at, by, source: "admin", type: "admin_action", note: patch.note });
  if (entries.length === 0) return;
  await replaceItem(
    tables().orders,
    "orderId",
    {
      ...existing,
      status: patch.status,
      payment: { ...existing.payment, status: patch.paymentStatus, reference },
      timeline: [...(existing.timeline ?? []), ...entries],
      updatedAt: now(),
      version: existing.version,
    },
    expectedVersion,
  );
}
