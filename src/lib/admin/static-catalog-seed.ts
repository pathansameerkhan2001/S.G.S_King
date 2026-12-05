import { categories as staticCategories } from "@/content/categories";
import { categoryDetails } from "@/content/categoryDetails";
import { featuredCombos } from "@/content/combos";
import type { CategoryInput, ComboInput, Product, ProductInput } from "@/lib/admin/schemas";
import { catalogProducts, type CatalogItem } from "@/lib/catalog";

/** Deterministic SKU derived from a static catalog slug when importing built-in products. */
export function defaultStaticSku(slug: string): string {
  return `SGS-${slug.toUpperCase().replace(/[^A-Z0-9]+/g, "-").slice(0, 32)}`;
}

/** Converts a static CatalogItem into a validated ProductInput for DynamoDB import or form prefill. */
export function catalogItemToProductInput(item: CatalogItem): ProductInput {
  const categoryId = item.categorySlug ?? "traditional-laddus";
  const firstImg = item.images[0]?.src;
  return {
    name: item.name,
    slug: item.slug,
    sku: item.sku ?? defaultStaticSku(item.slug),
    shortDescription: item.description ? item.description.slice(0, 280) : undefined,
    description: item.description ?? "",
    categoryId,
    variants: item.variants.map((v) => ({
      id: v.id,
      label: v.label,
      price: v.price,
      mrp: v.mrp,
      stock: v.stock,
    })),
    images: [],
    fallbackImageUrl: firstImg && firstImg.startsWith("/images/") ? firstImg : undefined,
    badge: item.badge,
    ingredients: item.ingredients?.join(", "),
    storage: item.storage,
    tags: item.tags ?? [],
    sweetCategories: item.sweetCategories ?? [],
    nutrition: item.nutrition ?? [],
    availability: item.availability,
    isBestseller: item.isBestseller,
    isFeatured: item.isBestseller,
    visible: true,
    displayOrder: item.displayOrder,
  };
}

/** All 7 static storefront categories as CategoryInputs. */
export function getStaticStorefrontCategoryInputs(): CategoryInput[] {
  return staticCategories.map((c, idx) => ({
    categoryId: c.slug,
    name: c.name,
    description: categoryDetails[c.slug].description,
    imageKey: undefined,
    fallbackImageUrl: c.image.src,
    displayOrder: (idx + 1) * 10,
    visible: true,
  }));
}

/** All 17 unified static storefront products (products.ts + sweets.ts) as ProductInputs. */
export function getStaticStorefrontProductInputs(): ProductInput[] {
  return catalogProducts.map(catalogItemToProductInput);
}

/** All 6 static storefront combos as ComboInputs (linking matched DynamoDB products + preserving includedItems). */
export function getStaticStorefrontComboInputs(dynamoProducts: Product[] = []): ComboInput[] {
  const byNormName = new Map(dynamoProducts.map((p) => [p.name.trim().toLowerCase(), p]));
  return featuredCombos.map((c) => {
    const linkedItems: ComboInput["items"] = [];
    for (const inc of c.includedItems) {
      const matched = byNormName.get(inc.name.trim().toLowerCase());
      if (matched && !linkedItems.some((x) => x.productId === matched.productId)) {
        linkedItems.push({ productId: matched.productId, quantity: 1 });
      }
    }
    return {
      name: c.name,
      slug: c.slug,
      description: c.description,
      items: linkedItems,
      includedItems: c.includedItems.map((inc) => ({ name: inc.name, quantity: inc.quantity })),
      price: c.price,
      mrp: c.mrp,
      packSize: c.packSize,
      badge: c.badge,
      images: [],
      fallbackImageUrl: c.image?.src.startsWith("/images/") ? c.image.src : undefined,
      availability: c.availability,
      isFeatured: true,
      visible: true,
      displayOrder: c.displayOrder,
    };
  });
}
