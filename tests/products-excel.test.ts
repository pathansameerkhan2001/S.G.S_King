import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";

import { categories as staticCategories } from "@/content/categories";
import {
  buildImportErrorReportWorkbook,
  buildProductsExportWorkbook,
  buildProductTemplateWorkbook,
  parseSpreadsheetBuffer,
  validateAndPreviewProductRows,
} from "@/lib/admin/product-excel";
import { productInput, type Product } from "@/lib/admin/schemas";
import { getStaticStorefrontProductInputs } from "@/lib/admin/static-catalog-seed";
import { catalogProducts } from "@/lib/catalog";
import {
  dynamoProductToCatalogItem,
  mergeCatalogForStorefront,
  mergeProductsForAdmin,
} from "@/lib/storefront/catalog-merge";

const makeDynamoProduct = (overrides: Partial<Product> = {}): Product => ({
  productId: "prd_test1234",
  name: "Kadapa Kaju Katli",
  slug: "kadapa-kaju-katli",
  sku: "SGS-KKK-250",
  shortDescription: "Rich cashew fudge made fresh.",
  description: "Prepared in small batches with Grade-A cashews.",
  categoryId: "sweets-chikkis",
  variants: [{ id: "250g", label: "250 g", price: 499, mrp: 549, stock: 25 }],
  images: ["media/products/2026/12/c4af53f3-6594-4819-babd-0cb8f8e843fe.png"],
  fallbackImageUrl: undefined,
  badge: "Festive",
  ingredients: "Cashews, Sugar, Cardamom",
  storage: "Store in airtight box.",
  tags: ["festive", "sweets"],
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

test("All 17 existing unified storefront products (including sweets & chikkis) appear in Admin and seed list without duplicates", () => {
  assert.equal(catalogProducts.length, 17);
  const seeds = getStaticStorefrontProductInputs();
  assert.equal(seeds.length, 17);
  assert.equal(new Set(seeds.map((s) => s.slug)).size, 17);

  // Empty DynamoDB -> all 17 static products visible in Admin
  const emptyAdmin = mergeProductsForAdmin([], []);
  assert.equal(emptyAdmin.length, 17);
  assert.ok(emptyAdmin.some((r) => r.slug === "sesame-til-chikki"));
  assert.ok(emptyAdmin.some((r) => r.slug === "peanut-chikki"));

  // Partial DynamoDB override (same slug) -> still 17, no duplicate
  const overridden = makeDynamoProduct({
    productId: "prd_peanut1",
    name: "Peanut Chikki Special",
    slug: "peanut-chikki",
    sku: "SGS-PEANUT-CHIKKI",
    categoryId: "sweets-chikkis",
  });
  const merged = mergeProductsForAdmin([overridden], []);
  assert.equal(merged.length, 17);
  const chikkiRows = merged.filter((r) => r.slug === "peanut-chikki");
  assert.equal(chikkiRows.length, 1);
  assert.equal(chikkiRows[0]?.source, "dynamodb");
  assert.equal(chikkiRows[0]?.name, "Peanut Chikki Special");
});

test("Storefront merge reflects added/edited/hidden DynamoDB products and preserves static fallback", () => {
  const newProduct = makeDynamoProduct();
  const hiddenExisting = makeDynamoProduct({
    productId: "prd_hidden1",
    name: "Masala Peanuts",
    slug: "masala-peanuts",
    sku: "SGS-MASALA-PEANUTS",
    categoryId: "roasted-nuts-snacks",
    visible: false,
  });

  const storefront = mergeCatalogForStorefront({
    dynamoProducts: [newProduct, hiddenExisting],
    dynamoCategories: [],
    dynamoCombos: [],
    suppressedStaticSlugs: ["sambar-powder"],
  });

  // 17 static - 1 hidden (masala-peanuts) - 1 suppressed (sambar-powder) + 1 new (kadapa-kaju-katli) = 16
  assert.equal(storefront.products.length, 16);
  const added = storefront.products.find((p) => p.slug === "kadapa-kaju-katli");
  assert.ok(added);
  assert.equal(added.images[0]?.src, "/api/media/products/2026/12/c4af53f3-6594-4819-babd-0cb8f8e843fe.png");
  assert.equal(added.isBestseller, true);
  assert.equal(storefront.products.some((p) => p.slug === "masala-peanuts"), false);
  assert.equal(storefront.products.some((p) => p.slug === "sambar-powder"), false);

  // CatalogItem conversion splits ingredients and maps nutrition/tags
  const item = dynamoProductToCatalogItem(newProduct);
  assert.deepEqual(item.ingredients, ["Cashews", "Sugar", "Cardamom"]);
  assert.deepEqual(item.tags, ["festive", "sweets"]);
  assert.equal(item.nutrition?.[0]?.label, "Energy");
});

test("Product schema validates required fields, SKUs, variants, and rejects invalid MRP or blank price", () => {
  const valid = productInput.safeParse({
    name: "Badam Halwa",
    slug: "badam-halwa",
    sku: "sgs-badam-1",
    categoryId: "sweets-chikkis",
    variants: [{ id: "250g", label: "250 g", price: 349, mrp: 399, stock: 12 }],
    images: [],
  });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.sku, "SGS-BADAM-1");
  }

  const blankPrice = productInput.safeParse({
    name: "Badam Halwa",
    slug: "badam-halwa",
    categoryId: "sweets-chikkis",
    variants: [{ id: "250g", label: "250 g", price: "" }],
  });
  assert.equal(blankPrice.success, false);

  const badMrp = productInput.safeParse({
    name: "Badam Halwa",
    slug: "badam-halwa",
    categoryId: "sweets-chikkis",
    variants: [{ id: "250g", label: "250 g", price: 500, mrp: 400 }],
  });
  assert.equal(badMrp.success, false);
});

test("Excel template generation and .xlsx/.csv parsing support valid rows, invalid rows, duplicates, and explicit Update Mode", async () => {
  const categories = staticCategories.map((c) => ({ categoryId: c.slug, name: c.name }));
  const templateBuf = await buildProductTemplateWorkbook(categories);
  const templateRows = await parseSpreadsheetBuffer(templateBuf, "template.xlsx");
  assert.equal(templateRows.length, 2);
  assert.equal(templateRows[0]?.productName, "Kadapa Dry Fruit Laddu");

  // Build test workbook with:
  // Row 2: valid new product (category matched by name, multi-variant)
  // Row 3: duplicate slug with existing DynamoDB product (skipped in create mode, updated in update mode)
  // Row 4: duplicate SKU within the same file (error)
  // Row 5: invalid row (unknown category + bad boolean + empty sellingPrice)
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Products");
  ws.addRow([
    "productName",
    "slug",
    "sku",
    "category",
    "shortDescription",
    "description",
    "sellingPrice",
    "mrp",
    "stock",
    "imageUrl",
    "ingredients",
    "storage",
    "isBestSeller",
    "isFeatured",
    "isActive",
    "tags",
    "variants",
    "sweetFilters",
  ]);
  ws.addRow([
    "Ghee Mysore Pak",
    "ghee-mysore-pak",
    "SGS-GMP-250",
    "Sweets & Chikkis",
    "Melt-in-mouth ghee sweet",
    "Traditional Mysore pak made with pure ghee.",
    349,
    399,
    18,
    "/images/collections/sweets-chikkis.svg",
    "Besan, Ghee, Sugar",
    "Cool dry place",
    "true",
    "true",
    "true",
    "festive, ghee",
    "250 g:349:399:18 | 500 g:649:749:10",
    "traditional-sweets",
  ]);
  ws.addRow([
    "Kadapa Kaju Katli Updated",
    "kadapa-kaju-katli",
    "SGS-KKK-250",
    "sweets-chikkis",
    "Updated cashew fudge",
    "Updated batch",
    529,
    599,
    40,
    "",
    "Cashews, Sugar",
    "Airtight box",
    "true",
    "false",
    "true",
    "cashew",
    "",
    "traditional-sweets",
  ]);
  ws.addRow([
    "Duplicate SKU Item",
    "unique-slug-item",
    "SGS-GMP-250",
    "sweets-chikkis",
    "",
    "",
    199,
    "",
    "",
    "",
    "",
    "",
    "false",
    "false",
    "true",
    "",
    "",
    "",
  ]);
  ws.addRow([
    "Broken Row",
    "broken-row",
    "SGS-BRK-1",
    "Nonexistent Category",
    "",
    "",
    "",
    "",
    "",
    "http://evil.example/img.jpg",
    "",
    "",
    "maybe",
    "false",
    "true",
    "",
    "",
    "",
  ]);

  const xlsxBuffer = Buffer.from(await wb.xlsx.writeBuffer());
  const parsedRows = await parseSpreadsheetBuffer(xlsxBuffer, "upload.xlsx");
  assert.equal(parsedRows.length, 4);

  const existing = [makeDynamoProduct()];

  // Default Create-only mode: existing product is skipped, never silently overwritten
  const previewCreateOnly = validateAndPreviewProductRows({
    fileName: "upload.xlsx",
    rawRows: parsedRows,
    existingProducts: existing,
    categories,
    allowUpdates: false,
  });
  assert.equal(previewCreateOnly.summary.createCount, 1);
  assert.equal(previewCreateOnly.summary.updateCount, 0);
  assert.equal(previewCreateOnly.summary.skippedCount, 1);
  assert.equal(previewCreateOnly.summary.errorCount, 2);
  assert.equal(previewCreateOnly.rows[0]?.parsed?.variants.length, 2);

  // Explicit Update mode: matched row becomes ready_update with diff summary
  const previewWithUpdates = validateAndPreviewProductRows({
    fileName: "upload.xlsx",
    rawRows: parsedRows,
    existingProducts: existing,
    categories,
    allowUpdates: true,
  });
  assert.equal(previewWithUpdates.summary.createCount, 1);
  assert.equal(previewWithUpdates.summary.updateCount, 1);
  assert.equal(previewWithUpdates.summary.errorCount, 2);
  assert.ok(previewWithUpdates.rows[1]?.changes.some((c) => c.includes("₹499 → ₹529")));

  // CSV parsing works with quoted commas
  const csv = [
    "productName,slug,sku,category,sellingPrice,ingredients,isActive",
    '"Roasted Almonds, Salted",roasted-almonds-salted,SGS-RAS-250,roasted-nuts-snacks,420,"Almonds, Rock Salt",true',
  ].join("\n");
  const csvRows = await parseSpreadsheetBuffer(Buffer.from(csv, "utf8"), "products.csv");
  assert.equal(csvRows.length, 1);
  assert.equal(csvRows[0]?.productName, "Roasted Almonds, Salted");
  assert.equal(csvRows[0]?.ingredients, "Almonds, Rock Salt");
});

test("Excel export and error report generate valid workbooks for all and filtered products", async () => {
  const categories = staticCategories.map((c) => ({ categoryId: c.slug, name: c.name }));
  const dynamoItem = makeDynamoProduct({ visible: false });
  const allMerged = mergeProductsForAdmin([dynamoItem], []);
  assert.equal(allMerged.length, 18);

  const fullMap = new Map([[dynamoItem.productId, dynamoItem]]);
  const allBuf = await buildProductsExportWorkbook(allMerged, categories, fullMap);
  const allExported = await parseSpreadsheetBuffer(allBuf, "all.xlsx");
  assert.equal(allExported.length, 18);

  const hiddenOnly = allMerged.filter((r) => !r.visible);
  const hiddenBuf = await buildProductsExportWorkbook(hiddenOnly, categories, fullMap);
  const hiddenExported = await parseSpreadsheetBuffer(hiddenBuf, "hidden.xlsx");
  assert.equal(hiddenExported.length, 1);
  assert.equal(hiddenExported[0]?.slug, "kadapa-kaju-katli");

  const errBuf = await buildImportErrorReportWorkbook([
    {
      rowNumber: 5,
      productName: "Broken Row",
      slug: "broken-row",
      sku: "SGS-BRK-1",
      status: "Failed validation",
      errors: ["Unknown category"],
    },
  ]);
  const errWb = new ExcelJS.Workbook();
  await errWb.xlsx.load(errBuf as unknown as ArrayBuffer);
  assert.equal(errWb.worksheets[0]?.rowCount, 2);
});
