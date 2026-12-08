import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { NextRequest } from "next/server";

import { categories as staticCategories } from "@/content/categories";
import { categoryInput, comboInput, type Category, type Combo, type Product } from "@/lib/admin/schemas";
import {
  getStaticStorefrontCategoryInputs,
  getStaticStorefrontComboInputs,
  getStaticStorefrontProductInputs,
} from "@/lib/admin/static-catalog-seed";
import { addToCart, clearCart, resolveLines, summarise } from "@/lib/cart/store";
import { catalogCombos, catalogProducts } from "@/lib/catalog";
import {
  registerCatalogCategories,
  registerCatalogItems,
  resolveRuntimeCategoryName,
  resolveRuntimeItemByKey,
} from "@/lib/catalog-runtime";
import {
  catalogItemToComboProduct,
  dynamoComboToCatalogItem,
  dynamoProductToCatalogItem,
  isCatalogRecordVisible,
  mergeCatalogForStorefront,
  mergeCategoriesForAdmin,
  mergeCombosForAdmin,
  mergeProductsForAdmin,
} from "@/lib/storefront/catalog-merge";
import { removeFromWishlist, toggleWishlist } from "@/lib/wishlist";
import { proxy } from "@/proxy";

const makeDynamoCategory = (overrides: Partial<Category> = {}): Category => ({
  categoryId: "festive-boxes",
  name: "Festive Gift Boxes",
  description: "Hand-packed sweets and dry fruits for gifting.",
  imageKey: "media/categories/2026/12/11111111-1111-4111-8111-111111111111.png",
  fallbackImageUrl: undefined,
  displayOrder: 80,
  visible: true,
  createdAt: "2026-12-05T10:00:00.000Z",
  updatedAt: "2026-12-05T10:00:00.000Z",
  version: 1,
  ...overrides,
});

const makeDynamoProduct = (overrides: Partial<Product> = {}): Product => ({
  productId: "prd_dynamo1",
  name: "Kadapa Kaju Katli",
  slug: "kadapa-kaju-katli",
  sku: "SGS-KKK-250",
  shortDescription: "Rich cashew fudge made in small batches.",
  description: "Full description for Kadapa Kaju Katli.",
  categoryId: "sweets-chikkis",
  variants: [{ id: "250g", label: "250 g", price: 499, mrp: 549, stock: 25 }],
  images: ["media/products/2026/12/c4af53f3-6594-4819-babd-0cb8f8e843fe.png"],
  fallbackImageUrl: undefined,
  badge: "Festive",
  ingredients: "Cashews, Sugar, Cardamom",
  storage: "Store in a cool dry container.",
  tags: ["sweets", "festive"],
  sweetCategories: ["traditional-sweets"],
  nutrition: [{ label: "Energy", value: "480 kcal" }],
  availability: "in_stock",
  isBestseller: true,
  isFeatured: true,
  visible: true,
  displayOrder: 5,
  createdAt: "2026-12-05T10:00:00.000Z",
  updatedAt: "2026-12-05T10:00:00.000Z",
  version: 1,
  ...overrides,
});

const makeDynamoCombo = (overrides: Partial<Combo> = {}): Combo => ({
  comboId: "cmb_dynamo1",
  name: "Winter Wellness Pack",
  slug: "winter-wellness-pack",
  description: "Assorted traditional chikkis, raw honey and almonds.",
  items: [{ productId: "prd_dynamo1", quantity: 2 }],
  includedItems: [
    { name: "Kadapa Kaju Katli", quantity: "500 g" },
    { name: "Wild Forest Honey", quantity: "250 g" },
  ],
  price: 1199,
  mrp: 1399,
  packSize: "750 g",
  badge: "Best Value",
  images: ["media/combos/2026/12/22222222-2222-4222-8222-222222222222.webp"],
  fallbackImageUrl: undefined,
  availability: "in_stock",
  isFeatured: true,
  visible: true,
  displayOrder: 12,
  createdAt: "2026-12-05T10:00:00.000Z",
  updatedAt: "2026-12-05T10:00:00.000Z",
  version: 1,
  ...overrides,
});

test("Phase 2 import seeds cover all 7 categories, 17 products, and 6 combos idempotently", () => {
  const catSeeds = getStaticStorefrontCategoryInputs();
  const prodSeeds = getStaticStorefrontProductInputs();
  const comboSeeds = getStaticStorefrontComboInputs();

  assert.equal(staticCategories.length, 7);
  assert.equal(catSeeds.length, 7);
  assert.equal(catalogProducts.length, 17);
  assert.equal(prodSeeds.length, 17);
  assert.equal(catalogCombos.length, 6);
  assert.equal(comboSeeds.length, 6);

  // Admin merge never duplicates existing DynamoDB categories, products, or combos
  const existingCat = makeDynamoCategory({ categoryId: "traditional-laddus", name: "Custom Laddus Name" });
  const adminCats = mergeCategoriesForAdmin([existingCat], []);
  assert.equal(adminCats.length, 7);
  assert.equal(adminCats.filter((c) => c.categoryId === "traditional-laddus").length, 1);
  assert.equal(adminCats.find((c) => c.categoryId === "traditional-laddus")?.name, "Custom Laddus Name");

  const existingProd = makeDynamoProduct({ productId: "prd_chikki1", slug: "peanut-chikki", name: "Edited Peanut Chikki" });
  const adminProds = mergeProductsForAdmin([existingProd], []);
  assert.equal(adminProds.length, 17);
  assert.equal(adminProds.filter((p) => p.slug === "peanut-chikki").length, 1);
  assert.equal(adminProds.find((p) => p.slug === "peanut-chikki")?.name, "Edited Peanut Chikki");

  const existingCombo = makeDynamoCombo({ comboId: "cmb_royal1", slug: "royal-dry-fruit-combo", name: "Edited Royal Combo" });
  const adminCombos = mergeCombosForAdmin([existingCombo], []);
  assert.equal(adminCombos.length, 6);
  assert.equal(adminCombos.filter((c) => c.slug === "royal-dry-fruit-combo").length, 1);
  assert.equal(adminCombos.find((c) => c.slug === "royal-dry-fruit-combo")?.name, "Edited Royal Combo");
});

test("Category and Combo Zod validation enforces integrity and S3 key rules", () => {
  const validCat = categoryInput.safeParse({
    categoryId: "festive-boxes",
    name: "Festive Gift Boxes",
    description: "Assorted boxes",
    imageKey: "media/categories/2026/12/11111111-1111-4111-8111-111111111111.png",
    displayOrder: 80,
    visible: true,
  });
  assert.equal(validCat.success, true);

  const badCatMedia = categoryInput.safeParse({
    categoryId: "festive-boxes",
    name: "Festive Gift Boxes",
    imageKey: "media/products/not-valid-key.exe",
  });
  assert.equal(badCatMedia.success, false);

  // Combo with includedItems and empty linked products passes
  const comboWithIncluded = comboInput.safeParse({
    name: "Family Gift Box",
    slug: "family-gift-box",
    items: [],
    includedItems: [{ name: "Peanut Chikki", quantity: "250 g" }],
    price: 599,
    mrp: 699,
  });
  assert.equal(comboWithIncluded.success, true);

  // Combo with neither items nor includedItems fails
  const emptyCombo = comboInput.safeParse({
    name: "Empty Box",
    slug: "empty-box",
    items: [],
    includedItems: [],
    price: 599,
  });
  assert.equal(emptyCombo.success, false);

  // MRP < price fails
  const badPriceCombo = comboInput.safeParse({
    name: "Bad Price Combo",
    slug: "bad-price-combo",
    includedItems: [{ name: "Laddu", quantity: "200 g" }],
    price: 700,
    mrp: 500,
  });
  assert.equal(badPriceCombo.success, false);
});

test("Storefront catalog merge handles new items, hidden visibility, S3 media, and category suppression isolation", () => {
  const customCat = makeDynamoCategory();
  const hiddenCat = makeDynamoCategory({
    categoryId: "instant-food-mixes",
    name: "Instant Food Mixes",
    visible: false,
  });
  const customProd = makeDynamoProduct({ categoryId: "festive-boxes" });
  const hiddenProd = makeDynamoProduct({
    productId: "prd_hide",
    slug: "dry-fruit-laddu",
    sku: "SGS-DRY-FRUIT-LADDU",
    categoryId: "traditional-laddus",
    visible: false,
  });
  const customCombo = makeDynamoCombo();
  const hiddenCombo = makeDynamoCombo({
    comboId: "cmb_hide",
    slug: "royal-dry-fruit-combo",
    visible: false,
  });

  const storefront = mergeCatalogForStorefront({
    dynamoProducts: [customProd, hiddenProd],
    dynamoCategories: [customCat, hiddenCat],
    dynamoCombos: [customCombo, hiddenCombo],
    // Deleting static product `traditional-laddus` must not suppress static category `traditional-laddus`
    suppressedStaticSlugs: ["traditional-laddus"],
    suppressedStaticCategorySlugs: [],
    suppressedStaticComboSlugs: [],
  });

  // Categories: 7 static - 1 hidden (instant-food-mixes) + 1 custom (festive-boxes) = 7
  assert.ok(storefront.categories.some((c) => c.slug === "traditional-laddus"));
  assert.ok(storefront.categories.some((c) => c.slug === "festive-boxes"));
  assert.equal(storefront.categories.some((c) => c.slug === "instant-food-mixes"), false);
  assert.equal(
    storefront.categories.find((c) => c.slug === "festive-boxes")?.image.src,
    "/api/media/categories/2026/12/11111111-1111-4111-8111-111111111111.png",
  );

  // Products: hidden product (`dry-fruit-laddu`) and suppressed product (`traditional-laddus`) excluded; custom product present
  assert.equal(storefront.products.some((p) => p.slug === "dry-fruit-laddu"), false);
  assert.equal(storefront.products.some((p) => p.slug === "traditional-laddus"), false);
  assert.ok(storefront.products.some((p) => p.slug === "kadapa-kaju-katli"));

  // Products in hidden category (`instant-food-mixes`) are also filtered from visible storefront products
  assert.equal(storefront.products.some((p) => p.categorySlug === "instant-food-mixes"), false);

  // Combos: 6 static - 1 hidden (`royal-dry-fruit-combo`) + 1 new (`winter-wellness-pack`) = 6
  assert.equal(storefront.combos.some((c) => c.slug === "royal-dry-fruit-combo"), false);
  const newComboItem = storefront.combos.find((c) => c.slug === "winter-wellness-pack");
  assert.ok(newComboItem);
  assert.equal(newComboItem.images[0]?.src, "/api/media/combos/2026/12/22222222-2222-4222-8222-222222222222.webp");

  const comboCard = catalogItemToComboProduct(newComboItem);
  assert.equal(comboCard.price, 1199);
  assert.equal(comboCard.includedItems.length, 2);

  // Empty DynamoDB falls back cleanly to 7 categories, 17 products, 6 combos
  const fallback = mergeCatalogForStorefront({
    dynamoProducts: [],
    dynamoCategories: [],
    dynamoCombos: [],
  });
  assert.equal(fallback.categories.length, 7);
  assert.equal(fallback.products.length, 17);
  assert.equal(fallback.combos.length, 6);
});

test("Dynamic catalog slugs bypass proxy whitelist while /policies/* and /admin/* remain guarded", () => {
  for (const route of [
    "https://sgskingfoods.com/products/brand-new-dynamo-laddu",
    "https://sgskingfoods.com/categories/festive-boxes",
    "https://sgskingfoods.com/combos/winter-wellness-pack",
    "https://sgskingfoods.com/policies/privacy",
  ]) {
    const res = proxy(new NextRequest(route));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-middleware-rewrite"), null);
  }

  const badPolicy = proxy(new NextRequest("https://sgskingfoods.com/policies/unknown-policy"));
  assert.equal(badPolicy.headers.get("x-middleware-rewrite"), "https://sgskingfoods.com/__not-found");

  const unauthAdminApi = proxy(new NextRequest("https://sgskingfoods.com/api/admin/products/export"));
  assert.equal(unauthAdminApi.status, 401);
});

test("Runtime catalog registry enables Cart and Wishlist resolution for new DynamoDB products and combos", () => {
  clearCart();
  const prodItem = mergeCatalogForStorefront({
    dynamoProducts: [makeDynamoProduct({ slug: "dynamic-cashew-barfi", productId: "prd_rt1" })],
    dynamoCategories: [makeDynamoCategory()],
    dynamoCombos: [],
  }).products.find((p) => p.slug === "dynamic-cashew-barfi");
  assert.ok(prodItem);

  const comboItem = dynamoComboToCatalogItem(
    makeDynamoCombo({ slug: "dynamic-gift-combo", comboId: "cmb_rt1" }),
    new Map([["prd_dynamo1", "Kadapa Kaju Katli"]]),
  );

  registerCatalogItems([prodItem, comboItem]);
  registerCatalogCategories([{ slug: "festive-boxes", name: "Festive Gift Boxes" }]);

  assert.equal(resolveRuntimeCategoryName("festive-boxes"), "Festive Gift Boxes");
  assert.equal(resolveRuntimeItemByKey("product:dynamic-cashew-barfi")?.name, "Kadapa Kaju Katli");
  assert.equal(resolveRuntimeItemByKey("combo:dynamic-gift-combo")?.name, "Winter Wellness Pack");

  assert.equal(addToCart("product:dynamic-cashew-barfi", "250g", 2), true);
  assert.equal(addToCart("combo:dynamic-gift-combo", "default", 1), true);

  const resolved = resolveLines([
    { itemKey: "product:dynamic-cashew-barfi", variantId: "250g", quantity: 2 },
    { itemKey: "combo:dynamic-gift-combo", variantId: "default", quantity: 1 },
  ]);
  assert.equal(resolved.length, 2);

  const summary = summarise(resolved);
  // 2 * 499 + 1 * 1199 = 2197
  assert.equal(summary.subtotal, 2197);
  // 2 * (549 - 499) + (1399 - 1199) = 100 + 200 = 300
  assert.equal(summary.savings, 300);

  toggleWishlist("product:dynamic-cashew-barfi");
  toggleWishlist("combo:dynamic-gift-combo");
  removeFromWishlist("product:dynamic-cashew-barfi");
  removeFromWishlist("combo:dynamic-gift-combo");
  clearCart();
});

test("Admin Products, Categories, and Combos mutations all invoke updateTag('catalog') cache invalidation", () => {
  const roots = [
    path.join(process.cwd(), "src/app/admin/(panel)/products/actions.ts"),
    path.join(process.cwd(), "src/app/admin/(panel)/categories/actions.ts"),
    path.join(process.cwd(), "src/app/admin/(panel)/combos/actions.ts"),
  ];
  for (const filePath of roots) {
    const src = fs.readFileSync(filePath, "utf8");
    assert.match(src, /updateTag\(["']catalog["']\)/, `${path.basename(path.dirname(filePath))} must call updateTag("catalog")`);
    assert.match(src, /revalidatePath\(["']\/["']/, `${path.basename(path.dirname(filePath))} must revalidate "/"`);
  }

  const importRouteSrc = fs.readFileSync(path.join(process.cwd(), "src/app/api/admin/products/import/route.ts"), "utf8");
  assert.match(importRouteSrc, /revalidateTag\(["']catalog["'],\s*\{\s*expire:\s*0\s*\}\)/);
  assert.doesNotMatch(importRouteSrc, /\bupdateTag\(/);
});

test("Visibility normalization treats missing visible/status fields as active and backfills missing legacy SKU", () => {
  assert.equal(isCatalogRecordVisible({}), true);
  assert.equal(isCatalogRecordVisible({ visible: undefined }), true);
  assert.equal(isCatalogRecordVisible({ visible: true }), true);
  assert.equal(isCatalogRecordVisible({ visible: false }), false);
  assert.equal(isCatalogRecordVisible({ isActive: false }), false);
  assert.equal(isCatalogRecordVisible({ status: "hidden" }), false);

  const legacyNoSku = makeDynamoProduct({
    productId: "prd_legacy1",
    slug: "legacy-test-product",
    sku: undefined as unknown as string,
    visible: undefined as unknown as boolean,
  });
  const catalogItem = dynamoProductToCatalogItem(legacyNoSku);
  assert.equal(catalogItem.sku, "SGS-LEGACY-TEST-PRODUCT");

  const storefront = mergeCatalogForStorefront({
    dynamoProducts: [legacyNoSku],
    dynamoCategories: [],
    dynamoCombos: [],
  });
  assert.ok(storefront.products.some((p) => p.slug === "legacy-test-product"));
});
