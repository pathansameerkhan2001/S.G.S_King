import assert from "node:assert/strict";
import test from "node:test";

import type { CatalogItem } from "@/lib/catalog";
import type { StorefrontCategoryView } from "@/lib/storefront/catalog-merge";
import { selectCategoryShowcase } from "@/lib/storefront/category-showcase";

const SLUG = "millet-nutrition-powders";
const category = (slug: string, name: string): StorefrontCategoryView =>
  ({ slug, name, tagline: "", description: "", image: null, displayOrder: 0 }) as unknown as StorefrontCategoryView;
const item = (slug: string, categorySlug: string, displayOrder: number, price = 199): CatalogItem =>
  ({
    key: `product:${slug}`,
    kind: "product",
    slug,
    name: slug.replace(/-/g, " "),
    description: `About ${slug}`,
    href: `/products/${slug}`,
    categorySlug,
    images: [{ src: `/images/${slug}.jpg`, alt: slug }],
    variants: [{ id: `${slug}-500g`, label: "500 g", price, mrp: price + 50 }],
    availability: "in_stock",
    isBestseller: false,
    displayOrder,
  }) as unknown as CatalogItem;

const categories = [category("sweets-chikkis", "Sweets & Chikkis"), category(SLUG, "Millet & Nutrition Powders")];

test("Millet section: shows only that category's catalogue products, in Admin display order, with prices", () => {
  const products = [
    item("multi-millet-mix", SLUG, 2, 249),
    item("peanut-chikki", "sweets-chikkis", 0),
    item("ragi-malt-powder", SLUG, 1, 199),
  ];
  const showcase = selectCategoryShowcase({ products, categories }, SLUG);
  assert.ok(showcase);
  assert.equal(showcase.category.name, "Millet & Nutrition Powders");
  assert.deepEqual(showcase.items.map((p) => p.slug), ["ragi-malt-powder", "multi-millet-mix"]);
  assert.deepEqual(showcase.cards.map((c) => c.variants[0].price), [199, 249]);
  assert.equal(showcase.cards[0].image?.src, "/images/ragi-malt-powder.jpg");
  assert.equal(showcase.cards[0].categorySlug, SLUG);
});

test("Millet section: empty category gives an empty list (section shows its empty state)", () => {
  const showcase = selectCategoryShowcase({ products: [item("peanut-chikki", "sweets-chikkis", 0)], categories }, SLUG);
  assert.ok(showcase);
  assert.equal(showcase.items.length, 0);
  assert.equal(showcase.cards.length, 0);
});

test("Millet section: hidden when the category is not live, products without a variant are skipped", () => {
  assert.equal(selectCategoryShowcase({ products: [item("ragi-malt-powder", SLUG, 0)], categories: [categories[0]] }, SLUG), null);
  const noVariant = { ...item("draft-mix", SLUG, 0), variants: [] } as CatalogItem;
  const showcase = selectCategoryShowcase({ products: [noVariant, item("ragi-malt-powder", SLUG, 1)], categories }, SLUG);
  assert.deepEqual(showcase?.items.map((p) => p.slug), ["ragi-malt-powder"]);
});

const MASALA = "masalas-spices";
const TEA = "tea-chai-blends";
const spiceCategories = [...categories, category(MASALA, "Masalas & Spices"), category(TEA, "Tea & Chai Blends")];

test("Masalas & Spices section: combines both categories, grouped in order, Admin display order inside each", () => {
  const products = [
    item("masala-chai", TEA, 1),
    item("sambar-powder", MASALA, 2),
    item("ragi-malt-powder", SLUG, 0),
    item("ginger-tea", TEA, 0),
    item("rasam-powder", MASALA, 1),
  ];
  const showcase = selectCategoryShowcase({ products, categories: spiceCategories }, [MASALA, TEA]);
  assert.ok(showcase);
  assert.deepEqual(showcase.categories.map((c) => c.slug), [MASALA, TEA]);
  assert.deepEqual(showcase.items.map((p) => p.slug), ["rasam-powder", "sambar-powder", "ginger-tea", "masala-chai"]);
  assert.equal(showcase.cards.length, 4);
});

test("Masalas & Spices section: no duplicate products, even if a slug or product repeats", () => {
  const chai = item("masala-chai", TEA, 0);
  const showcase = selectCategoryShowcase({ products: [chai, chai, item("rasam-powder", MASALA, 0)], categories: spiceCategories }, [MASALA, TEA, MASALA]);
  assert.deepEqual(showcase?.items.map((p) => p.slug), ["rasam-powder", "masala-chai"]);
  assert.deepEqual(showcase?.categories.map((c) => c.slug), [MASALA, TEA]);
});

test("Masalas & Spices section: empty or hidden categories are handled", () => {
  const onlyTea = selectCategoryShowcase({ products: [item("masala-chai", TEA, 0)], categories: spiceCategories }, [MASALA, TEA]);
  assert.deepEqual(onlyTea?.items.map((p) => p.slug), ["masala-chai"], "empty masala category still shows tea");

  const bothEmpty = selectCategoryShowcase({ products: [], categories: spiceCategories }, [MASALA, TEA]);
  assert.equal(bothEmpty?.items.length, 0, "section shows its empty state");

  const teaHidden = selectCategoryShowcase({ products: [item("masala-chai", TEA, 0), item("rasam-powder", MASALA, 0)], categories: [category(MASALA, "Masalas & Spices")] }, [MASALA, TEA]);
  assert.deepEqual(teaHidden?.items.map((p) => p.slug), ["rasam-powder"], "products of a hidden category are not shown");
  assert.equal(selectCategoryShowcase({ products: [], categories }, [MASALA, TEA]), null, "section omitted when neither category is live");
});
