import type { CategorySlug } from "@/content/categories";
import type { SweetBadge, SweetProduct } from "@/content/sweets";
import type { CatalogItem } from "@/lib/catalog";
import type { StorefrontCategoryView } from "@/lib/storefront/catalog-merge";

export type CategoryShowcase = {
  /** First live category (used for single-category sections). */
  category: StorefrontCategoryView;
  /** All requested categories that are live, in the requested order. */
  categories: StorefrontCategoryView[];
  /** Live catalogue items, grouped by category in the requested order, then Admin display order. No duplicates. */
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
 * Picks one or more categories and their products from the storefront
 * catalogue (which already contains only published, visible items). Returns
 * null when none of the categories is live, so the homepage section is omitted.
 */
export function selectCategoryShowcase(
  catalog: { products: CatalogItem[]; categories: StorefrontCategoryView[] },
  categorySlugs: string | readonly string[],
): CategoryShowcase | null {
  const slugs = [...new Set(typeof categorySlugs === "string" ? [categorySlugs] : categorySlugs)];
  const categories = slugs.flatMap((slug) => catalog.categories.filter((c) => c.slug === slug).slice(0, 1));
  if (categories.length === 0) return null;

  const seen = new Set<string>();
  const items = categories.flatMap((category) =>
    catalog.products
      .filter((p) => p.categorySlug === category.slug && p.variants.length > 0)
      .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name))
      .filter((p) => {
        if (seen.has(p.key)) return false;
        seen.add(p.key);
        return true;
      }),
  );
  return { category: categories[0], categories, items, cards: items.map(toShowcaseCard) };
}
