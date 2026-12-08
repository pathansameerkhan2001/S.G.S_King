"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import type { ActionState } from "@/components/admin/forms";
import { categoryInput, fieldErrors } from "@/lib/admin/schemas";
import { readPayload } from "@/lib/server/admin-data";
import { requireAdmin } from "@/lib/server/auth";
import { actionError } from "@/lib/server/load";
import {
  createCategory,
  deleteCategory,
  ensureStorefrontCategories,
  getCategory,
  updateCategory,
} from "@/lib/server/repo/catalog";
import { verifyMediaObject } from "@/lib/server/repo/media";
import { isCatalogRecordVisible } from "@/lib/storefront/catalog-merge";

type Payload = { isNew: boolean; version?: number; data: unknown };

function revalidateCategoryPaths(slug?: string) {
  updateTag("catalog");
  updateTag("categories");
  revalidatePath("/admin/categories");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
  revalidatePath("/shop");
  revalidatePath("/search");
  revalidatePath("/api/catalog");
  revalidatePath("/sitemap.xml");
  if (slug) revalidatePath(`/categories/${slug}`);
}

export async function saveCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const payload = readPayload<Payload>(formData);
  if (!payload) return { ok: false, message: "Invalid form submission." };
  const parsed = categoryInput.safeParse(payload.data);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields." };

  try {
    if (parsed.data.imageKey) {
      const ok = await verifyMediaObject(parsed.data.imageKey, "image");
      if (!ok) {
        return {
          ok: false,
          errors: { imageKey: "Selected category image could not be verified in S3." },
          message: "Please fix the highlighted fields.",
        };
      }
    }

    if (payload.isNew) await createCategory(parsed.data);
    else await updateCategory(parsed.data, Number(payload.version));

    const persisted = await getCategory(parsed.data.categoryId);
    if (!persisted) {
      return { ok: false, message: "Category write could not be confirmed in DynamoDB." };
    }
  } catch (e) {
    return actionError(e);
  }
  revalidateCategoryPaths(parsed.data.categoryId);
  redirect(`/admin/categories?saved=${encodeURIComponent(parsed.data.name)}`);
}

export async function toggleCategoryVisibility(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  let error: string | undefined;
  let savedName: string | undefined;
  try {
    if (!/^[a-z0-9-]{2,80}$/.test(id)) throw new Error("Invalid category");
    const existing = await getCategory(id);
    if (!existing) throw new Error("Category not found.");
    const nextVisible = !isCatalogRecordVisible(existing as typeof existing & { isActive?: boolean; status?: string });
    await updateCategory(
      {
        categoryId: existing.categoryId,
        name: existing.name,
        description: existing.description,
        imageKey: existing.imageKey,
        fallbackImageUrl: existing.fallbackImageUrl,
        displayOrder: existing.displayOrder,
        visible: nextVisible,
      },
      existing.version,
    );
    savedName = `${existing.name} (${nextVisible ? "Visible" : "Hidden"})`;
    revalidateCategoryPaths(existing.categoryId);
  } catch (e) {
    error = actionError(e).message;
  }
  redirect(
    error
      ? `/admin/categories?error=${encodeURIComponent(error)}`
      : `/admin/categories?saved=${encodeURIComponent(savedName ?? "Category")}`,
  );
}

export async function removeCategory(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  let error: string | undefined;
  try {
    if (!/^[a-z0-9-]{2,80}$/.test(id)) throw new Error("Invalid category");
    await deleteCategory(id, Number(formData.get("version")));
  } catch (e) {
    error = actionError(e).message;
  }
  revalidateCategoryPaths(id);
  redirect(error ? `/admin/categories?error=${encodeURIComponent(error)}` : "/admin/categories?deleted=1");
}

export async function importStorefrontCategories() {
  await requireAdmin();
  let created = 0;
  let error: string | undefined;
  try {
    const res = await ensureStorefrontCategories();
    created = res.created;
  } catch (e) {
    error = actionError(e).message;
  }
  revalidateCategoryPaths();
  redirect(
    error
      ? `/admin/categories?error=${encodeURIComponent(error)}`
      : `/admin/categories?saved=${encodeURIComponent(`${created} storefront categor${created === 1 ? "y" : "ies"}`)}`,
  );
}
