"use server";

import { randomBytes } from "node:crypto";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import type { ActionState } from "@/components/admin/forms";
import {
  couponInput,
  fieldErrors,
  homepageInput,
  reviewInput,
  settingsInput,
  type Coupon,
  type Review,
} from "@/lib/admin/schemas";
import { readPayload } from "@/lib/server/admin-data";
import { getAdminSession, requireAdmin } from "@/lib/server/auth";
import { saveAnnouncementBarWithDeps, saveHeroSliderWithDeps } from "@/lib/server/cms-service";
import { actionError } from "@/lib/server/load";
import { getOrder, listCategories, listProducts } from "@/lib/server/repo/catalog";
import { readDoc, writeDoc } from "@/lib/server/repo/documents";
import { verifyMediaObject } from "@/lib/server/repo/media";
import { DEFAULT_HOMEPAGE_CONFIG } from "@/lib/storefront/cms";

type DocPayload = { etag: string | null; data: unknown };
const invalid: ActionState = { ok: false, message: "Invalid form submission." };
const now = () => new Date().toISOString();

// ---------------------------------------------------------------- announcement bar
export async function saveAnnouncementBar(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/announcement");
  const payload = readPayload<DocPayload>(formData);
  const outcome = await saveAnnouncementBarWithDeps(
    payload,
    {
      requireSession: getAdminSession,
      readSettings: () => readDoc("settings"),
      writeSettings: (data, etag) => writeDoc("settings", data, etag),
      invalidate: () => {
        updateTag("announcement-bar");
        updateTag("settings");
        revalidatePath("/", "layout");
        revalidatePath("/admin/announcement");
        revalidatePath("/admin/settings");
      },
    },
    actionError,
  );
  if (!outcome.saved) return outcome.state;
  redirect("/admin/announcement?saved=Announcement%20Bar");
}

// ---------------------------------------------------------------- hero slider
export async function saveHero(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/hero");
  const payload = readPayload<DocPayload>(formData);
  const outcome = await saveHeroSliderWithDeps(
    payload,
    {
      requireSession: getAdminSession,
      readHomepage: () => readDoc("homepage"),
      writeHomepage: (data, etag) => writeDoc("homepage", data, etag),
      verifyMedia: verifyMediaObject,
      invalidate: () => {
        updateTag("hero");
        updateTag("homepage");
        revalidatePath("/", "layout");
        revalidatePath("/admin/hero");
        revalidatePath("/admin/homepage");
      },
    },
    actionError,
  );
  if (!outcome.saved) return outcome.state;
  redirect("/admin/hero?saved=Hero%20Slider");
}

// ---------------------------------------------------------------- settings
export async function saveSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const payload = readPayload<DocPayload>(formData);
  if (!payload) return invalid;
  const parsed = settingsInput.safeParse(payload.data);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields." };
  try {
    const current = await readDoc("settings");
    if (current.etag !== payload.etag) {
      return { ok: false, message: "These settings were changed by someone else. Reload and try again." };
    }
    const merged = {
      ...parsed.data,
      announcementBar: current.data?.announcementBar ?? parsed.data.announcementBar,
      announcement: current.data?.announcementBar
        ? current.data.announcementBar.items.map((i) => i.label).slice(0, 8)
        : parsed.data.announcement,
      suppressedStaticSlugs: current.data?.suppressedStaticSlugs ?? parsed.data.suppressedStaticSlugs ?? [],
      suppressedStaticCategorySlugs:
        current.data?.suppressedStaticCategorySlugs ?? parsed.data.suppressedStaticCategorySlugs ?? [],
      suppressedStaticComboSlugs:
        current.data?.suppressedStaticComboSlugs ?? parsed.data.suppressedStaticComboSlugs ?? [],
    };
    await writeDoc("settings", merged, current.etag);
  } catch (e) {
    return actionError(e);
  }
  updateTag("settings");
  updateTag("announcement-bar");
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
  redirect("/admin/settings?saved=Store%20settings");
}

// ---------------------------------------------------------------- homepage
export async function saveHomepage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const payload = readPayload<DocPayload>(formData);
  if (!payload) return invalid;
  const parsed = homepageInput.safeParse(payload.data);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields." };
  try {
    const [products, categories, current] = await Promise.all([listProducts(), listCategories(), readDoc("homepage")]);
    if (current.etag !== payload.etag) {
      return { ok: false, message: "Homepage settings were changed by someone else. Reload and try again." };
    }
    const productIds = new Set(products.map((p) => p.productId));
    const categoryIds = new Set(categories.map((c) => c.categoryId));
    if (parsed.data.featuredProductIds.some((id) => !productIds.has(id))) {
      return { ok: false, message: "A featured product no longer exists. Reload and try again." };
    }
    if (parsed.data.collectionOrder.some((id) => !categoryIds.has(id))) {
      return { ok: false, message: "A category in the collection order no longer exists. Reload and try again." };
    }
    const ids = parsed.data.promoSections.map((s) => s.id);
    if (new Set(ids).size !== ids.length) return { ok: false, message: "Promotional section IDs must be unique." };
    const next = {
      ...parsed.data,
      hero: current.data?.hero ?? DEFAULT_HOMEPAGE_CONFIG.hero,
      heroSlider: current.data?.heroSlider ?? DEFAULT_HOMEPAGE_CONFIG.heroSlider,
    };
    await writeDoc("homepage", next, current.etag);
  } catch (e) {
    return actionError(e);
  }
  updateTag("homepage");
  revalidatePath("/");
  revalidatePath("/admin/homepage");
  redirect("/admin/homepage?saved=Homepage");
}

// ---------------------------------------------------------------- reviews
function refreshReviews() {
  updateTag("reviews");
  revalidatePath("/");
  revalidatePath("/admin/reviews");
}

export async function saveReview(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const payload = readPayload<{ etag: string | null; data: Record<string, unknown> }>(formData);
  if (!payload) return invalid;
  const id = typeof payload.data.id === "string" && payload.data.id ? payload.data.id : `rev_${randomBytes(6).toString("hex")}`;
  const parsed = reviewInput.safeParse({ ...payload.data, id });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields." };
  try {
    // Verified purchase is derived server-side: only true when linked to a real order.
    let verifiedPurchase = false;
    if (parsed.data.orderId) {
      if (!(await getOrder(parsed.data.orderId))) {
        return { ok: false, errors: { orderId: "No order with this ID exists." }, message: "Please fix the highlighted fields." };
      }
      verifiedPurchase = true;
    }
    const { data: reviews, etag } = await readDoc("reviews");
    if (etag !== payload.etag) return { ok: false, message: "Reviews were changed by someone else. Reload and try again." };
    const existing = reviews.find((r) => r.id === id);
    const review: Review = { ...parsed.data, verifiedPurchase, createdAt: existing?.createdAt ?? now(), updatedAt: now() };
    const next = existing ? reviews.map((r) => (r.id === id ? review : r)) : [...reviews, review];
    await writeDoc("reviews", next, etag);
  } catch (e) {
    return actionError(e);
  }
  refreshReviews();
  redirect(`/admin/reviews?saved=${encodeURIComponent(parsed.data.customerName)}`);
}

export async function removeReview(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  let error: string | undefined;
  try {
    const { data, etag } = await readDoc("reviews");
    await writeDoc("reviews", data.filter((r) => r.id !== id), etag);
  } catch (e) {
    error = actionError(e).message;
  }
  refreshReviews();
  redirect(error ? `/admin/reviews?error=${encodeURIComponent(error)}` : "/admin/reviews?deleted=1");
}

// ---------------------------------------------------------------- coupons
export async function saveCoupon(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const payload = readPayload<{ etag: string | null; originalCode?: string; data: unknown }>(formData);
  if (!payload) return invalid;
  const parsed = couponInput.safeParse(payload.data);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields." };
  try {
    const { data: coupons, etag } = await readDoc("coupons");
    if (etag !== payload.etag) return { ok: false, message: "Coupons were changed by someone else. Reload and try again." };
    const original = payload.originalCode ? coupons.find((c) => c.code === payload.originalCode) : undefined;
    if (coupons.some((c) => c.code === parsed.data.code && c.code !== payload.originalCode)) {
      return { ok: false, errors: { code: "This code already exists." }, message: "Please fix the highlighted fields." };
    }
    const coupon: Coupon = { ...parsed.data, usedCount: original?.usedCount ?? 0, createdAt: original?.createdAt ?? now(), updatedAt: now() };
    const next = original ? coupons.map((c) => (c.code === payload.originalCode ? coupon : c)) : [...coupons, coupon];
    await writeDoc("coupons", next, etag);
  } catch (e) {
    return actionError(e);
  }
  revalidatePath("/admin/coupons");
  redirect(`/admin/coupons?saved=${encodeURIComponent(parsed.data.code)}`);
}

export async function removeCoupon(formData: FormData) {
  await requireAdmin();
  const code = String(formData.get("code") ?? "");
  let error: string | undefined;
  try {
    const { data, etag } = await readDoc("coupons");
    await writeDoc("coupons", data.filter((c) => c.code !== code), etag);
  } catch (e) {
    error = actionError(e).message;
  }
  revalidatePath("/admin/coupons");
  redirect(error ? `/admin/coupons?error=${encodeURIComponent(error)}` : "/admin/coupons?deleted=1");
}
