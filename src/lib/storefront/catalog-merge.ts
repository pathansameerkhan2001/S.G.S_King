import type { Category as StaticCategory } from "@/content/categories";
import { categories as staticCategories, categoryHref } from "@/content/categories";
import { categoryDetails as staticCategoryDetails } from "@/content/categoryDetails";
import type { ComboProduct } from "@/content/combos";
import type { Category, Combo, Product } from "@/lib/admin/schemas";
import { defaultStaticSku } from "@/lib/admin/static-catalog-seed";
import { catalogCombos, catalogProducts, itemKey, type CatalogItem } from "@/lib/catalog";
import { storefrontMediaUrl } from "@/lib/storefront/cms";

export type StorefrontCategoryView = {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  image: { src: string; width: number; height: number; alt: string };
  displayOrder: number;
};

export type MergedAdminProductRow = {
  source: "dynamodb" | "static";
  productId?: string;
  version?: number;
  name: string;
  slug: string;
  sku: string;
  categoryId: string;
  variants: Product["variants"];
  images: string[];
  fallbackImageUrl?: string;
  availability: Product["availability"];
  visible: boolean;
  isBestseller: boolean;
  isFeatured: boolean;
  displayOrder: number;
  updatedAt?: string;
  sweetCategories: Product["sweetCategories"];
};

export type MergedAdminCategoryRow = {
  source: "dynamodb" | "static";
  categoryId: string;
  version?: number;
  name: string;
  description: string;
  imageKey?: string;
  fallbackImageUrl?: string;
  displayOrder: number;
  visible: boolean;
};

export type MergedAdminComboRow = {
  source: "dynamodb" | "static";
  comboId?: string;
  version?: number;
  name: string;
  slug: string;
  items: Combo["items"];
  includedItems: Combo["includedItems"];
  price: number;
  mrp?: number;
  packSize?: string;
  badge?: string;
  images: string[];
  fallbackImageUrl?: string;
  availability: Combo["availability"];
  isFeatured: boolean;
  visible: boolean;
  displayOrder: number;
};

const staticCategoryMap = new Map<string, StaticCategory>(staticCategories.map((c) => [c.slug, c]));

export function isCatalogRecordVisible(record: {
  visible?: boolean;
  isActive?: boolean;
  status?: string;
}): boolean {
  if (record.visible === false) return false;
  if (record.isActive === false) return false;
  if (typeof record.status === "string" && ["hidden", "inactive", "draft", "archived"].includes(record.status.trim().toLowerCase())) {
    return false;
  }
  return true;
}

export function splitIngredients(raw?: string): string[] | undefined {
  if (!raw?.trim()) return undefined;
  const list = raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length > 0 ? list : undefined;
}

export function dynamoProductToCatalogItem(p: Product): CatalogItem {
  const s3Images = p.images
    .map((key) => storefrontMediaUrl(key))
    .filter((src): src is string => Boolean(src))
    .map((src) => ({ src, alt: p.name, fit: "cover" as const }));
  const fallbackImages = p.fallbackImageUrl
    ? [{ src: p.fallbackImageUrl, alt: p.name, fit: "cover" as const }]
    : [];

  return {
    key: itemKey("product", p.slug),
    kind: "product",
    slug: p.slug,
    sku: p.sku ?? defaultStaticSku(p.slug),
    name: p.name,
    shortDescription: p.shortDescription,
    description: p.description || p.shortDescription,
    href: `/products/${p.slug}`,
    categorySlug: p.categoryId,
    images: s3Images.length > 0 ? s3Images : fallbackImages,
    variants: p.variants.map((v) => ({
      id: v.id,
      label: v.label,
      price: v.price,
      mrp: v.mrp,
      stock: v.stock,
    })),
    badge: p.badge ?? (p.isBestseller ? "Bestseller" : undefined),
    availability: p.availability,
    isBestseller: p.isBestseller,
    displayOrder: p.displayOrder,
    addedOn: p.createdAt?.slice(0, 10),
    ingredients: splitIngredients(p.ingredients),
    storage: p.storage,
    nutrition: p.nutrition?.length ? p.nutrition : undefined,
    tags: p.tags?.length ? p.tags : undefined,
    sweetCategories: p.sweetCategories?.length ? p.sweetCategories : undefined,
  };
}

export function dynamoComboToCatalogItem(c: Combo, productNames: Map<string, string>): CatalogItem {
  const s3Images = c.images
    .map((key) => storefrontMediaUrl(key))
    .filter((src): src is string => Boolean(src))
    .map((src) => ({ src, alt: c.name, fit: "cover" as const }));
  const fallbackImages = c.fallbackImageUrl
    ? [{ src: c.fallbackImageUrl, alt: c.name, fit: "cover" as const }]
    : [];

  const includedItems =
    c.includedItems && c.includedItems.length > 0
      ? c.includedItems.map((inc) => ({ name: inc.name, quantity: inc.quantity }))
      : c.items.map((item) => ({
          name: productNames.get(item.productId) ?? item.productId,
          quantity: `${item.quantity}×`,
        }));

  return {
    key: itemKey("combo", c.slug),
    kind: "combo",
    slug: c.slug,
    name: c.name,
    description: c.description,
    href: `/combos/${c.slug}`,
    categorySlug: null,
    images: s3Images.length > 0 ? s3Images : fallbackImages,
    variants: [
      {
        id: "default",
        label: c.packSize ?? `${includedItems.length} items`,
        price: c.price,
        mrp: c.mrp,
      },
    ],
    badge: c.badge,
    availability: c.availability,
    isBestseller: false,
    displayOrder: c.displayOrder,
    addedOn: c.createdAt?.slice(0, 10),
    includedItems,
    packSize: c.packSize,
  };
}

export function mergeProductsForAdmin(
  dynamoProducts: Product[],
  suppressedStaticSlugs: string[] = [],
): MergedAdminProductRow[] {
  const suppressed = new Set(suppressedStaticSlugs);
  const bySlug = new Set(dynamoProducts.map((p) => p.slug));

  const ddbRows: MergedAdminProductRow[] = dynamoProducts.map((p) => ({
    source: "dynamodb",
    productId: p.productId,
    version: p.version,
    name: p.name,
    slug: p.slug,
    sku: p.sku ?? defaultStaticSku(p.slug),
    categoryId: p.categoryId,
    variants: p.variants,
    images: p.images,
    fallbackImageUrl: p.fallbackImageUrl,
    availability: p.availability,
    visible: isCatalogRecordVisible(p as Product & { isActive?: boolean; status?: string }),
    isBestseller: p.isBestseller,
    isFeatured: p.isFeatured,
    displayOrder: p.displayOrder,
    updatedAt: p.updatedAt,
    sweetCategories: p.sweetCategories ?? [],
  }));

  const staticRows: MergedAdminProductRow[] = catalogProducts
    .filter((item) => !bySlug.has(item.slug) && !suppressed.has(item.slug))
    .map((item) => ({
      source: "static",
      name: item.name,
      slug: item.slug,
      sku: item.sku ?? defaultStaticSku(item.slug),
      categoryId: item.categorySlug ?? "traditional-laddus",
      variants: item.variants,
      images: [],
      fallbackImageUrl: item.images[0]?.src,
      availability: item.availability,
      visible: true,
      isBestseller: item.isBestseller,
      isFeatured: item.isBestseller,
      displayOrder: item.displayOrder,
      sweetCategories: item.sweetCategories ?? [],
    }));

  return [...ddbRows, ...staticRows].sort(
    (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name),
  );
}

export function mergeCategoriesForAdmin(
  dynamoCategories: Category[],
  suppressedCategorySlugs: string[] = [],
): MergedAdminCategoryRow[] {
  const suppressed = new Set(suppressedCategorySlugs);
  const byId = new Set(dynamoCategories.map((c) => c.categoryId));

  const ddbRows: MergedAdminCategoryRow[] = dynamoCategories.map((c) => ({
    source: "dynamodb",
    categoryId: c.categoryId,
    version: c.version,
    name: c.name,
    description: c.description,
    imageKey: c.imageKey,
    fallbackImageUrl: c.fallbackImageUrl ?? staticCategoryMap.get(c.categoryId)?.image.src,
    displayOrder: c.displayOrder,
    visible: isCatalogRecordVisible(c as Category & { isActive?: boolean; status?: string }),
  }));

  const staticRows: MergedAdminCategoryRow[] = staticCategories
    .filter((c) => !byId.has(c.slug) && !suppressed.has(c.slug))
    .map((c, idx) => ({
      source: "static",
      categoryId: c.slug,
      name: c.name,
      description: staticCategoryDetails[c.slug].description,
      fallbackImageUrl: c.image.src,
      displayOrder: (idx + 1) * 10,
      visible: true,
    }));

  return [...ddbRows, ...staticRows].sort(
    (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name),
  );
}

export function mergeCombosForAdmin(
  dynamoCombos: Combo[],
  suppressedComboSlugs: string[] = [],
): MergedAdminComboRow[] {
  const suppressed = new Set(suppressedComboSlugs);
  const bySlug = new Set(dynamoCombos.map((c) => c.slug));

  const ddbRows: MergedAdminComboRow[] = dynamoCombos.map((c) => ({
    source: "dynamodb",
    comboId: c.comboId,
    version: c.version,
    name: c.name,
    slug: c.slug,
    items: c.items,
    includedItems: c.includedItems ?? [],
    price: c.price,
    mrp: c.mrp,
    packSize: c.packSize,
    badge: c.badge,
    images: c.images,
    fallbackImageUrl: c.fallbackImageUrl,
    availability: c.availability,
    isFeatured: c.isFeatured,
    visible: isCatalogRecordVisible(c as Combo & { isActive?: boolean; status?: string }),
    displayOrder: c.displayOrder,
  }));

  const staticRows: MergedAdminComboRow[] = catalogCombos
    .filter((c) => !bySlug.has(c.slug) && !suppressed.has(c.slug))
    .map((c) => ({
      source: "static",
      name: c.name,
      slug: c.slug,
      items: [],
      includedItems: (c.includedItems ?? []).map((x) => ({ name: x.name, quantity: x.quantity })),
      price: c.variants[0]?.price ?? 0,
      mrp: c.variants[0]?.mrp,
      packSize: c.packSize,
      badge: c.badge,
      images: [],
      fallbackImageUrl: c.images[0]?.src,
      availability: c.availability,
      isFeatured: true,
      visible: true,
      displayOrder: c.displayOrder,
    }));

  return [...ddbRows, ...staticRows].sort(
    (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name),
  );
}

export function mergeCatalogForStorefront(params: {
  dynamoProducts: Product[];
  dynamoCategories: Category[];
  dynamoCombos: Combo[];
  suppressedStaticSlugs?: string[];
  suppressedStaticCategorySlugs?: string[];
  suppressedStaticComboSlugs?: string[];
}): {
  items: CatalogItem[];
  products: CatalogItem[];
  combos: CatalogItem[];
  categories: StorefrontCategoryView[];
} {
  const suppressedProducts = new Set(params.suppressedStaticSlugs ?? []);
  const suppressedCategories = new Set(params.suppressedStaticCategorySlugs ?? []);
  const suppressedCombos = new Set(params.suppressedStaticComboSlugs ?? []);

  const ddbProductBySlug = new Map(params.dynamoProducts.map((p) => [p.slug, p]));
  const ddbProductNames = new Map(params.dynamoProducts.map((p) => [p.productId, p.name]));

  // Categories: start with unsuppressed static categories, override/extend from DynamoDB
  const categoryMap = new Map<string, StorefrontCategoryView>();
  staticCategories.forEach((c, index) => {
    if (suppressedCategories.has(c.slug)) return;
    const details = staticCategoryDetails[c.slug];
    categoryMap.set(c.slug, {
      slug: c.slug,
      name: c.name,
      tagline: details?.tagline ?? "Rayalaseema Special",
      description: details?.description ?? c.name,
      image: c.image,
      displayOrder: (index + 1) * 10,
    });
  });
  for (const cat of params.dynamoCategories) {
    if (!isCatalogRecordVisible(cat as Category & { isActive?: boolean; status?: string })) {
      categoryMap.delete(cat.categoryId);
      continue;
    }
    const base = staticCategoryMap.get(cat.categoryId);
    const details = staticCategoryDetails[cat.categoryId as keyof typeof staticCategoryDetails];
    const s3Url = storefrontMediaUrl(cat.imageKey);
    const fallbackImg = cat.fallbackImageUrl ?? base?.image.src;
    categoryMap.set(cat.categoryId, {
      slug: cat.categoryId,
      name: cat.name,
      tagline: details?.tagline ?? "Rayalaseema Special",
      description: cat.description || details?.description || cat.name,
      image: s3Url
        ? { src: s3Url, width: 800, height: 640, alt: cat.name }
        : fallbackImg
          ? { src: fallbackImg, width: 800, height: 640, alt: cat.name }
          : { src: `/images/collections/${cat.categoryId}.svg`, width: 800, height: 640, alt: cat.name },
      displayOrder: cat.displayOrder,
    });
  }
  const visibleCategorySlugs = new Set(categoryMap.keys());

  // Products: visible DynamoDB products + unimported, unsuppressed static products
  const visibleDdbProducts = params.dynamoProducts
    .filter((p) => isCatalogRecordVisible(p as Product & { isActive?: boolean; status?: string }))
    .map(dynamoProductToCatalogItem);

  const fallbackProducts = catalogProducts.filter(
    (item) => !ddbProductBySlug.has(item.slug) && !suppressedProducts.has(item.slug),
  );

  const products = [...visibleDdbProducts, ...fallbackProducts]
    .filter((p) => !p.categorySlug || visibleCategorySlugs.has(p.categorySlug) || (params.dynamoCategories.length === 0 && suppressedCategories.size === 0))
    .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));

  // Combos: visible DynamoDB combos + unimported, unsuppressed static combos
  const ddbComboBySlug = new Map(params.dynamoCombos.map((c) => [c.slug, c]));
  const visibleDdbCombos = params.dynamoCombos
    .filter((c) => isCatalogRecordVisible(c as Combo & { isActive?: boolean; status?: string }))
    .map((c) => dynamoComboToCatalogItem(c, ddbProductNames));
  const fallbackCombos = catalogCombos.filter(
    (c) => !ddbComboBySlug.has(c.slug) && !suppressedCombos.has(c.slug),
  );
  const combos = [...visibleDdbCombos, ...fallbackCombos].sort(
    (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name),
  );

  const categories = [...categoryMap.values()].sort(
    (a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name),
  );

  return {
    items: [...products, ...combos],
    products,
    combos,
    categories,
  };
}

export function catalogItemToComboProduct(item: CatalogItem): ComboProduct {
  const firstVariant = item.variants[0];
  const firstImage = item.images[0];
  return {
    id: item.key,
    slug: item.slug,
    name: item.name,
    description: item.description ?? "",
    image: firstImage
      ? { src: firstImage.src, alt: firstImage.alt || item.name, fit: firstImage.fit ?? "cover" }
      : null,
    price: firstVariant?.price ?? 0,
    mrp: firstVariant?.mrp,
    badge: item.badge,
    includedItems: item.includedItems ?? [],
    packSize: item.packSize,
    availability: item.availability,
    displayOrder: item.displayOrder,
  };
}

export { categoryHref };
