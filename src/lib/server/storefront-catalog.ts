import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import type { CatalogItem } from "@/lib/catalog";
import { ConfigError } from "@/lib/server/env";
import { listCategories, listCombos, listProducts } from "@/lib/server/repo/catalog";
import { readDoc } from "@/lib/server/repo/documents";
import { mergeCatalogForStorefront, type StorefrontCategoryView } from "@/lib/storefront/catalog-merge";

function isRecoverableAwsError(e: unknown): boolean {
  if (e instanceof ConfigError) return true;
  const name = (e as { name?: string })?.name ?? "";
  const message = String((e as Error)?.message ?? "");
  return (
    name === "CredentialsProviderError" ||
    name === "AccessDenied" ||
    name === "AccessDeniedException" ||
    name === "ResourceNotFoundException" ||
    name === "NoSuchBucket" ||
    /credential/i.test(message)
  );
}

/**
 * Cached storefront catalog reader backed by DynamoDB + static catalog fallback.
 * Invalidated immediately on any Admin product/category/combo mutation via `updateTag("catalog")`.
 */
export async function getStorefrontCatalogData(): Promise<{
  items: CatalogItem[];
  products: CatalogItem[];
  combos: CatalogItem[];
  categories: StorefrontCategoryView[];
}> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog", "products", "categories", "combos");

  try {
    const [dynamoProducts, dynamoCategories, dynamoCombos, settingsDoc] = await Promise.all([
      listProducts(),
      listCategories(),
      listCombos(),
      readDoc("settings"),
    ]);
    return mergeCatalogForStorefront({
      dynamoProducts,
      dynamoCategories,
      dynamoCombos,
      suppressedStaticSlugs: settingsDoc.data?.suppressedStaticSlugs ?? [],
      suppressedStaticCategorySlugs: settingsDoc.data?.suppressedStaticCategorySlugs ?? [],
      suppressedStaticComboSlugs: settingsDoc.data?.suppressedStaticComboSlugs ?? [],
    });
  } catch (e) {
    if (!isRecoverableAwsError(e)) {
      console.error("[storefront] failed to read catalog from AWS, falling back to static catalog", e);
    }
    return mergeCatalogForStorefront({
      dynamoProducts: [],
      dynamoCategories: [],
      dynamoCombos: [],
      suppressedStaticSlugs: [],
    });
  }
}

export async function getStorefrontProduct(slug: string): Promise<CatalogItem | undefined> {
  const { products } = await getStorefrontCatalogData();
  return products.find((p) => p.slug === slug);
}

export async function getStorefrontCombo(slug: string): Promise<CatalogItem | undefined> {
  const { combos } = await getStorefrontCatalogData();
  return combos.find((c) => c.slug === slug);
}

export async function getStorefrontCategory(slug: string): Promise<StorefrontCategoryView | undefined> {
  const { categories } = await getStorefrontCatalogData();
  return categories.find((c) => c.slug === slug);
}

export async function getStorefrontItemsInCategory(slug: string): Promise<CatalogItem[]> {
  const { products } = await getStorefrontCatalogData();
  return products.filter((p) => p.categorySlug === slug);
}

export async function getStorefrontBestSellers(): Promise<CatalogItem[]> {
  const { products } = await getStorefrontCatalogData();
  return products.filter((p) => p.isBestseller);
}

export async function getStorefrontRelatedItems(item: CatalogItem, limit = 4): Promise<CatalogItem[]> {
  const { items } = await getStorefrontCatalogData();
  const sameCategory = items.filter(
    (i) => i.key !== item.key && i.kind === item.kind && item.categorySlug && i.categorySlug === item.categorySlug,
  );
  const others = items.filter(
    (i) => i.key !== item.key && i.kind === item.kind && !sameCategory.some((s) => s.key === i.key),
  );
  return [...sameCategory, ...others].slice(0, limit);
}

export async function getStorefrontProductsInCombo(combo: CatalogItem): Promise<CatalogItem[]> {
  const { products } = await getStorefrontCatalogData();
  const norm = (s: string) => s.toLowerCase().trim();
  const names = new Set((combo.includedItems ?? []).map((x) => norm(x.name)));
  return products.filter((p) => names.has(norm(p.name)));
}
