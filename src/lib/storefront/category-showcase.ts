import type { CategorySlug } from "@/content/categories";
import type { SweetBadge, SweetProduct } from "@/content/sweets";
import type { CatalogItem } from "@/lib/catalog";
import type { StorefrontCategoryView } from "@/lib/storefront/catalog-merge";

export type CategoryShowcase = {
  category: StorefrontCategoryView;
  /** Live catalogue items in the category, in Admin display order. */
  items: CatalogItem[];
  /** The same items shaped for the homepage product cards. */
  cards: SweetProduct[];
};

/** Maps a catalogue item to the homepage product-card shape (same card as Sweets & Chikkis). */
export function toShowcaseCard(item: CatalogItem): SweetProduct {
  return {
    categorySlug: (item.categorySlug ?? "") as CategorySlug,
    id: item.slug,
    slug: item.slug,
    name: item.name,
    description: item.description ?? item.shortDescription ?? "",
    categories: [],
    image: item.images[0] ?? null,
    variants: item.variants.map((v) => ({ id: v.id, label: v.label, price: v.price, mrp: v.mrp })),
    badge: item.badge as SweetBadge | undefined,
    ingredients: item.ingredients,
    availability: item.availability,
    displayOrder: item.displayOrder,
  };
}

/**
 * Picks one category and its products from the storefront catalogue (which
 * already contains only published, visible items). Returns null when the
 * category itself is not live, so the homepage section is omitted.
 */
export function selectCategoryShowcase(
  catalog: { products: CatalogItem[]; categories: StorefrontCategoryView[] },
  categorySlug: string,
): CategoryShowcase | null {
  const category = catalog.categories.find((c) => c.slug === categorySlug);
  if (!category) return null;
  const items = catalog.products
    .filter((p) => p.categorySlug === categorySlug && p.variants.length > 0)
    .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
  return { category, items, cards: items.map(toShowcaseCard) };
}
