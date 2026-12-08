"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import type { ActionState } from "@/components/admin/forms";
import { comboInput, fieldErrors } from "@/lib/admin/schemas";
import { readPayload } from "@/lib/server/admin-data";
import { requireAdmin } from "@/lib/server/auth";
import { actionError } from "@/lib/server/load";
import {
  createCombo,
  deleteCombo,
  getCombo,
  importStorefrontCombos,
  updateCombo,
  updateStaticComboSlugSuppression,
} from "@/lib/server/repo/catalog";
import { verifyMediaObject } from "@/lib/server/repo/media";
import { isCatalogRecordVisible } from "@/lib/storefront/catalog-merge";

type Payload = { comboId?: string; version?: number; data: unknown };

function revalidateComboPaths(slug?: string, previousSlug?: string) {
  updateTag("catalog");
  updateTag("combos");
  revalidatePath("/admin/combos");
  revalidatePath("/admin");
  revalidatePath("/", "layout");
  revalidatePath("/shop");
  revalidatePath("/search");
  revalidatePath("/api/catalog");
  revalidatePath("/sitemap.xml");
  if (slug) revalidatePath(`/combos/${slug}`);
  if (previousSlug && previousSlug !== slug) revalidatePath(`/combos/${previousSlug}`);
}

export async function saveCombo(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const payload = readPayload<Payload>(formData);
  if (!payload) return { ok: false, message: "Invalid form submission." };
  const parsed = comboInput.safeParse(payload.data);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields." };
  const ids = parsed.data.items.map((i) => i.productId);
  if (new Set(ids).size !== ids.length) return { ok: false, errors: { items: "Each product can only be added once (adjust the quantity instead)." } };

  try {
    for (const key of parsed.data.images) {
      const ok = await verifyMediaObject(key, "image");
      if (!ok) {
        return {
          ok: false,
          errors: { images: `Selected image (${key.split("/").pop()}) could not be verified in S3.` },
          message: "Please fix the highlighted fields.",
        };
      }
    }

    let previousSlug: string | undefined;
    const comboId = payload.comboId
      ? ((previousSlug = (await getCombo(payload.comboId))?.slug), await updateCombo(payload.comboId, parsed.data, Number(payload.version)), payload.comboId)
      : await createCombo(parsed.data);

    const persisted = await getCombo(comboId);
    if (!persisted) {
      return { ok: false, message: "Combo write could not be confirmed in DynamoDB." };
    }
    revalidateComboPaths(parsed.data.slug, previousSlug);
  } catch (e) {
    return actionError(e);
  }
  redirect(`/admin/combos?saved=${encodeURIComponent(parsed.data.name)}`);
}

export async function toggleComboVisibility(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  let error: string | undefined;
  let savedName: string | undefined;
  try {
    if (!/^cmb_[a-z0-9]+$/.test(id)) throw new Error("Invalid combo");
    const existing = await getCombo(id);
    if (!existing) throw new Error("Combo not found.");
    const nextVisible = !isCatalogRecordVisible(existing as typeof existing & { isActive?: boolean; status?: string });
    await updateCombo(
      existing.comboId,
      {
        name: existing.name,
        slug: existing.slug,
        description: existing.description,
        items: existing.items,
        includedItems: existing.includedItems ?? [],
        price: existing.price,
        mrp: existing.mrp,
        packSize: existing.packSize,
        badge: existing.badge,
        images: existing.images,
        fallbackImageUrl: existing.fallbackImageUrl,
        availability: existing.availability,
        isFeatured: existing.isFeatured,
        visible: nextVisible,
        displayOrder: existing.displayOrder,
      },
      existing.version,
    );
    savedName = `${existing.name} (${nextVisible ? "Visible" : "Hidden"})`;
    revalidateComboPaths(existing.slug);
  } catch (e) {
    error = actionError(e).message;
  }
  redirect(
    error
      ? `/admin/combos?error=${encodeURIComponent(error)}`
      : `/admin/combos?saved=${encodeURIComponent(savedName ?? "Combo")}`,
  );
}

export async function removeCombo(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  let error: string | undefined;
  let slug: string | undefined;
  try {
    if (!/^cmb_[a-z0-9]+$/.test(id)) throw new Error("Invalid combo");
    const existing = await getCombo(id);
    slug = existing?.slug;
    await deleteCombo(id, Number(formData.get("version")));
  } catch (e) {
    error = actionError(e).message;
  }
  revalidateComboPaths(slug);
  redirect(error ? `/admin/combos?error=${encodeURIComponent(error)}` : "/admin/combos?deleted=1");
}

export async function removeStaticFallbackCombo(formData: FormData) {
  await requireAdmin();
  const slug = String(formData.get("slug") ?? "").trim();
  let error: string | undefined;
  try {
    if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("Invalid combo slug");
    await updateStaticComboSlugSuppression(slug, true);
  } catch (e) {
    error = actionError(e).message;
  }
  revalidateComboPaths(slug);
  redirect(error ? `/admin/combos?error=${encodeURIComponent(error)}` : "/admin/combos?deleted=1");
}

export async function importBuiltInStorefrontCombos() {
  await requireAdmin();
  let created = 0;
  let skipped = 0;
  let error: string | undefined;
  try {
    const res = await importStorefrontCombos();
    created = res.created;
    skipped = res.skipped;
  } catch (e) {
    error = actionError(e).message;
  }
  revalidateComboPaths();
  redirect(
    error
      ? `/admin/combos?error=${encodeURIComponent(error)}`
      : `/admin/combos?saved=${encodeURIComponent(`Imported ${created} combo${created === 1 ? "" : "s"} (${skipped} already present)`)}`,
  );
}
