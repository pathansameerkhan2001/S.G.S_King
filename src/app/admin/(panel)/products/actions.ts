"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import type { ActionState } from "@/components/admin/forms";
import { fieldErrors, productInput } from "@/lib/admin/schemas";
import { defaultStaticSku } from "@/lib/admin/static-catalog-seed";
import { readPayload } from "@/lib/server/admin-data";
import { requireAdmin } from "@/lib/server/auth";
import { actionError } from "@/lib/server/load";
import {
  createProduct,
  deleteProduct,
  ensureStorefrontCategories,
  getCategory,
  getProduct,
  importStorefrontProducts,
  updateProduct,
  updateStaticSlugSuppression,
} from "@/lib/server/repo/catalog";
import { verifyMediaObject } from "@/lib/server/repo/media";
import { isCatalogRecordVisible } from "@/lib/storefront/catalog-merge";

type Payload = { productId?: string; version?: number; data: unknown };

function revalidateCatalogPaths(slug?: string, categoryId?: string, previous?: { slug?: string; categoryId?: string }) {
  updateTag("catalog");
  updateTag("products");
  updateTag("categories");
  updateTag("combos");
  revalidatePath("/admin/products");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
  revalidatePath("/shop");
  revalidatePath("/search");
  revalidatePath("/api/catalog");
  revalidatePath("/sitemap.xml");
  if (slug) revalidatePath(`/products/${slug}`);
  if (previous?.slug && previous.slug !== slug) revalidatePath(`/products/${previous.slug}`);
  if (categoryId) revalidatePath(`/categories/${categoryId}`);
  if (previous?.categoryId && previous.categoryId !== categoryId) revalidatePath(`/categories/${previous.categoryId}`);
}

export async function saveProduct(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const payload = readPayload<Payload>(formData);
  if (!payload) return { ok: false, message: "Invalid form submission." };

  const parsed = productInput.safeParse(payload.data);
  if (!parsed.success) {
    return { ok: false, errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields." };
  }

  const variantIds = parsed.data.variants.map((v) => v.id);
  if (new Set(variantIds).size !== variantIds.length) {
    return { ok: false, errors: { variants: "Each size needs a unique ID." }, message: "Please fix the highlighted fields." };
  }

  let productId = payload.productId;
  let previous: { slug?: string; categoryId?: string } | undefined;
  try {
    let cat = await getCategory(parsed.data.categoryId);
    if (!cat) {
      await ensureStorefrontCategories();
      cat = await getCategory(parsed.data.categoryId);
    }
    if (!cat) {
      return { ok: false, errors: { categoryId: "Choose an existing category." }, message: "Please fix the highlighted fields." };
    }

    for (const key of parsed.data.images) {
      const ok = await verifyMediaObject(key, "image");
      if (!ok) {
        return {
          ok: false,
          errors: { images: `Image “${key.split("/").pop()}” could not be verified in S3.` },
          message: "Please fix the highlighted fields.",
        };
      }
    }

    if (productId) {
      const existing = await getProduct(productId);
      if (existing) previous = { slug: existing.slug, categoryId: existing.categoryId };
      await updateProduct(productId, parsed.data, Number(payload.version));
    } else {
      productId = await createProduct(parsed.data);
    }

    const persisted = await getProduct(productId);
    if (!persisted) {
      return { ok: false, message: "Product write could not be confirmed in DynamoDB. Please check AWS permissions and retry." };
    }
  } catch (e) {
    return actionError(e);
  }

  revalidateCatalogPaths(parsed.data.slug, parsed.data.categoryId, previous);
  redirect(`/admin/products?saved=${encodeURIComponent(parsed.data.name)}`);
}

export async function toggleProductVisibility(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  let error: string | undefined;
  let savedName: string | undefined;
  try {
    if (!/^prd_[a-z0-9]+$/.test(id)) throw new Error("Invalid product");
    const existing = await getProduct(id);
    if (!existing) throw new Error("Product not found in DynamoDB.");
    const nextVisible = !isCatalogRecordVisible(existing as typeof existing & { isActive?: boolean; status?: string });
    await updateProduct(
      id,
      {
        name: existing.name,
        slug: existing.slug,
        sku: existing.sku ?? defaultStaticSku(existing.slug),
        shortDescription: existing.shortDescription,
        description: existing.description,
        categoryId: existing.categoryId,
        variants: existing.variants,
        images: existing.images,
        fallbackImageUrl: existing.fallbackImageUrl,
        badge: existing.badge,
        ingredients: existing.ingredients,
        storage: existing.storage,
        tags: existing.tags ?? [],
        sweetCategories: existing.sweetCategories ?? [],
        nutrition: existing.nutrition ?? [],
        availability: existing.availability,
        isBestseller: existing.isBestseller,
        isFeatured: existing.isFeatured,
        visible: nextVisible,
        displayOrder: existing.displayOrder,
      },
      existing.version,
    );
    savedName = `${existing.name} (${nextVisible ? "Visible" : "Hidden"})`;
    revalidateCatalogPaths(existing.slug, existing.categoryId);
  } catch (e) {
    error = actionError(e).message;
  }
  redirect(
    error
      ? `/admin/products?error=${encodeURIComponent(error)}`
      : `/admin/products?saved=${encodeURIComponent(savedName ?? "Product")}`,
  );
}

export async function removeProduct(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const version = Number(formData.get("version"));
  let error: string | undefined;
  let slug: string | undefined;
  let categoryId: string | undefined;
  try {
    if (!/^prd_[a-z0-9]+$/.test(id)) throw new Error("Invalid product");
    const existing = await getProduct(id);
    slug = existing?.slug;
    categoryId = existing?.categoryId;
    await deleteProduct(id, version);
  } catch (e) {
    error = actionError(e).message;
  }
  revalidateCatalogPaths(slug, categoryId);
  redirect(error ? `/admin/products?error=${encodeURIComponent(error)}` : "/admin/products?deleted=1");
}

export async function removeStaticFallbackProduct(formData: FormData) {
  await requireAdmin();
  const slug = String(formData.get("slug") ?? "");
  let error: string | undefined;
  try {
    if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("Invalid product slug");
    await updateStaticSlugSuppression(slug, true);
  } catch (e) {
    error = actionError(e).message;
  }
  revalidateCatalogPaths(slug);
  redirect(error ? `/admin/products?error=${encodeURIComponent(error)}` : "/admin/products?deleted=1");
}

export async function importBuiltInStorefrontProducts() {
  await requireAdmin();
  let summary = "";
  let error: string | undefined;
  try {
    const { created, skipped } = await importStorefrontProducts();
    summary = created > 0 ? `${created} storefront product(s) imported (${skipped} already existed)` : "All storefront products are already in DynamoDB";
  } catch (e) {
    error = actionError(e).message;
  }
  revalidateCatalogPaths();
  redirect(
    error
      ? `/admin/products?error=${encodeURIComponent(error)}`
      : `/admin/products?saved=${encodeURIComponent(summary)}`,
  );
}
