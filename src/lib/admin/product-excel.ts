import ExcelJS from "exceljs";

import {
  fieldErrors,
  imageMediaKey,
  productInput,
  staticImagePath,
  sweetCategoryValues,
  type Category,
  type Product,
  type ProductInput,
} from "@/lib/admin/schemas";
import type { MergedAdminProductRow } from "@/lib/storefront/catalog-merge";

export const EXCEL_COLUMNS = [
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
] as const;

export type ImportRowStatus = "ready_create" | "ready_update" | "skipped_duplicate" | "error";

export type ParsedImportRow = {
  rowNumber: number;
  raw: Record<string, string>;
  parsed?: ProductInput;
  matchedProductId?: string;
  matchedProductVersion?: number;
  matchedBy?: "slug" | "sku";
  changes: string[];
  errors: string[];
  status: ImportRowStatus;
};

export type ImportPreviewResult = {
  fileName: string;
  totalRows: number;
  rows: ParsedImportRow[];
  summary: {
    createCount: number;
    updateCount: number;
    skippedCount: number;
    errorCount: number;
  };
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

const variantIdFromLabel = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 30) || "default";

const HEADER_ALIASES: Record<string, string> = {
  productname: "productName",
  name: "productName",
  slug: "slug",
  sku: "sku",
  category: "category",
  categoryid: "category",
  shortdescription: "shortDescription",
  description: "description",
  sellingprice: "sellingPrice",
  price: "sellingPrice",
  mrp: "mrp",
  stock: "stock",
  stockquantity: "stock",
  imageurl: "imageUrl",
  images: "imageUrl",
  ingredients: "ingredients",
  storage: "storage",
  isbestseller: "isBestSeller",
  bestseller: "isBestSeller",
  isfeatured: "isFeatured",
  featured: "isFeatured",
  isactive: "isActive",
  visible: "isActive",
  active: "isActive",
  tags: "tags",
  variants: "variants",
  sweetfilters: "sweetFilters",
  sweetcategories: "sweetFilters",
};

function normalizeHeader(raw: string): string {
  const key = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
  return HEADER_ALIASES[key] ?? raw.trim();
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") return value.text.trim();
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((r) => r.text).join("").trim();
    }
    if ("result" in value && value.result !== undefined) return String(value.result).trim();
  }
  return String(value).trim();
}

function parseBool(raw: string, defaultValue: boolean): { ok: true; value: boolean } | { ok: false } {
  const v = raw.trim().toLowerCase();
  if (!v) return { ok: true, value: defaultValue };
  if (v === "true" || v === "1" || v === "yes" || v === "y") return { ok: true, value: true };
  if (v === "false" || v === "0" || v === "no" || v === "n") return { ok: true, value: false };
  return { ok: false };
}

/** RFC-4180 aware CSV parser supporting quoted commas, doubled quotes, and CRLF/LF. */
export function parseCsvRows(csvText: string): Record<string, string>[] {
  const clean = csvText.replace(/^\uFEFF/, "");
  const matrix: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some((cell) => cell !== "")) matrix.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== "")) matrix.push(row);
  }

  if (matrix.length < 2) return [];
  const headers = matrix[0].map(normalizeHeader);
  return matrix.slice(1).map((cells) => {
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) record[h] = cells[idx] ?? "";
    });
    return record;
  });
}

export async function parseSpreadsheetBuffer(
  buffer: Buffer | Uint8Array,
  fileName: string,
): Promise<Record<string, string>[]> {
  if (fileName.toLowerCase().endsWith(".csv")) {
    return parseCsvRows(Buffer.from(buffer).toString("utf8"));
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 2) return [];

  const headers: string[] = [];
  sheet.getRow(1).eachCell({ includeEmpty: true }, (cell, colNumber) => {
    headers[colNumber] = normalizeHeader(cellToString(cell.value));
  });

  const rows: Record<string, string>[] = [];
  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const record: Record<string, string> = {};
    let nonEmpty = false;
    headers.forEach((h, colNumber) => {
      if (!h) return;
      const val = cellToString(row.getCell(colNumber).value);
      if (val) nonEmpty = true;
      record[h] = val;
    });
    if (nonEmpty) rows.push(record);
  }
  return rows;
}

function parseVariantsCell(
  variantsRaw: string,
  sellingPriceRaw: string,
  mrpRaw: string,
  stockRaw: string,
): { ok: true; variants: ProductInput["variants"] } | { ok: false; error: string } {
  const trimmed = variantsRaw.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as Array<Record<string, unknown>>;
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return { ok: false, error: "variants JSON must be a non-empty array" };
      }
      const mapped = parsed.map((v) => ({
        id: String(v.id ?? variantIdFromLabel(String(v.label ?? "default"))),
        label: String(v.label ?? "").trim(),
        price: v.price as number,
        mrp: v.mrp === "" || v.mrp === null || v.mrp === undefined ? undefined : (v.mrp as number),
        stock: v.stock === "" || v.stock === null || v.stock === undefined ? undefined : (v.stock as number),
      }));
      return { ok: true, variants: mapped };
    } catch {
      return { ok: false, error: "Invalid JSON in variants column" };
    }
  }

  if (trimmed.length > 0) {
    const parts = trimmed.split("|").map((p) => p.trim()).filter(Boolean);
    const variants: ProductInput["variants"] = [];
    for (const part of parts) {
      const segs = part.split(":").map((s) => s.trim());
      if (segs.length < 2) {
        return { ok: false, error: `Invalid variant segment "${part}" (use "250 g:269:299:20")` };
      }
      const [label, priceStr, mrpStr, stockStr] = segs;
      variants.push({
        id: variantIdFromLabel(label),
        label,
        price: priceStr as unknown as number,
        mrp: mrpStr ? (mrpStr as unknown as number) : undefined,
        stock: stockStr ? (stockStr as unknown as number) : undefined,
      });
    }
    return { ok: true, variants };
  }

  if (!sellingPriceRaw.trim()) {
    return { ok: false, error: "sellingPrice (or variants) is required" };
  }

  return {
    ok: true,
    variants: [
      {
        id: "default",
        label: "Standard",
        price: sellingPriceRaw.trim() as unknown as number,
        mrp: mrpRaw.trim() ? (mrpRaw.trim() as unknown as number) : undefined,
        stock: stockRaw.trim() ? (stockRaw.trim() as unknown as number) : undefined,
      },
    ],
  };
}

function summarizeDiff(existing: Product, incoming: ProductInput): string[] {
  const diffs: string[] = [];
  if (existing.name !== incoming.name) diffs.push(`name: "${existing.name}" → "${incoming.name}"`);
  if (existing.categoryId !== incoming.categoryId) diffs.push(`category: ${existing.categoryId} → ${incoming.categoryId}`);
  const oldPrice = existing.variants[0]?.price;
  const newPrice = incoming.variants[0]?.price;
  if (oldPrice !== newPrice) diffs.push(`price: ₹${oldPrice ?? 0} → ₹${newPrice ?? 0}`);
  const oldStock = existing.variants[0]?.stock;
  const newStock = incoming.variants[0]?.stock;
  if (oldStock !== newStock) diffs.push(`stock: ${oldStock ?? "—"} → ${newStock ?? "—"}`);
  if (existing.visible !== incoming.visible) diffs.push(`active: ${existing.visible} → ${incoming.visible}`);
  if (existing.isBestseller !== incoming.isBestseller) diffs.push(`bestseller: ${existing.isBestseller} → ${incoming.isBestseller}`);
  if ((existing.description ?? "") !== incoming.description) diffs.push("description updated");
  if (diffs.length === 0) diffs.push("No field differences (metadata refresh)");
  return diffs;
}

export function validateAndPreviewProductRows(params: {
  fileName: string;
  rawRows: Record<string, string>[];
  existingProducts: Product[];
  categories: Pick<Category, "categoryId" | "name">[];
  allowUpdates: boolean;
}): ImportPreviewResult {
  const categoryLookup = new Map<string, string>();
  for (const c of params.categories) {
    categoryLookup.set(c.categoryId.toLowerCase(), c.categoryId);
    categoryLookup.set(c.name.trim().toLowerCase(), c.categoryId);
  }

  const bySlug = new Map(params.existingProducts.map((p) => [p.slug.toLowerCase(), p]));
  const bySku = new Map(
    params.existingProducts
      .filter((p) => Boolean(p.sku))
      .map((p) => [p.sku!.trim().toUpperCase(), p]),
  );

  const seenFileSlugs = new Set<string>();
  const seenFileSkus = new Set<string>();

  const rows: ParsedImportRow[] = params.rawRows.map((raw, idx) => {
    const rowNumber = idx + 2;
    const errors: string[] = [];

    const name = (raw.productName ?? "").trim();
    const slug = (raw.slug ?? "").trim().toLowerCase() || slugify(name);
    const sku = (raw.sku ?? "").trim().toUpperCase();
    const categoryRaw = (raw.category ?? "").trim().toLowerCase();
    const categoryId = categoryLookup.get(categoryRaw);

    if (!name) errors.push("productName is required");
    if (!slug) errors.push("slug is required");
    if (!categoryId) errors.push(`Unknown category "${raw.category ?? ""}"`);

    if (slug) {
      if (seenFileSlugs.has(slug)) errors.push(`Duplicate slug "${slug}" within file`);
      seenFileSlugs.add(slug);
    }
    if (sku) {
      if (seenFileSkus.has(sku)) errors.push(`Duplicate SKU "${sku}" within file`);
      seenFileSkus.add(sku);
    }

    const bestParsed = parseBool(raw.isBestSeller ?? "", false);
    if (!bestParsed.ok) errors.push(`Invalid boolean for isBestSeller: "${raw.isBestSeller}"`);
    const featParsed = parseBool(raw.isFeatured ?? "", false);
    if (!featParsed.ok) errors.push(`Invalid boolean for isFeatured: "${raw.isFeatured}"`);
    const activeParsed = parseBool(raw.isActive ?? "", true);
    if (!activeParsed.ok) errors.push(`Invalid boolean for isActive: "${raw.isActive}"`);

    const variantsParsed = parseVariantsCell(
      raw.variants ?? "",
      raw.sellingPrice ?? "",
      raw.mrp ?? "",
      raw.stock ?? "",
    );
    if (!variantsParsed.ok) errors.push(variantsParsed.error);

    // Image references: accept comma-separated S3 keys or built-in /images/... path
    const imageRefs = (raw.imageUrl ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const s3Images: string[] = [];
    let fallbackImageUrl: string | undefined;
    for (const ref of imageRefs) {
      if (imageMediaKey.safeParse(ref).success) {
        s3Images.push(ref);
      } else if (staticImagePath.safeParse(ref).success && !fallbackImageUrl) {
        fallbackImageUrl = ref;
      } else {
        errors.push(`Invalid imageUrl "${ref}" (must be an S3 media/... key or /images/... path)`);
      }
    }

    const tags = (raw.tags ?? "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 15);

    const sweetFiltersRaw = (raw.sweetFilters ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const sweetCategories: ProductInput["sweetCategories"] = [];
    for (const sf of sweetFiltersRaw) {
      if ((sweetCategoryValues as readonly string[]).includes(sf)) {
        sweetCategories.push(sf as ProductInput["sweetCategories"][number]);
      } else {
        errors.push(`Invalid sweetFilters value "${sf}"`);
      }
    }

    let candidate: ProductInput | undefined;
    if (errors.length === 0 && categoryId && variantsParsed.ok && bestParsed.ok && featParsed.ok && activeParsed.ok) {
      const validated = productInput.safeParse({
        name,
        slug,
        sku: sku || undefined,
        shortDescription: (raw.shortDescription ?? "").trim() || undefined,
        description: (raw.description ?? "").trim(),
        categoryId,
        variants: variantsParsed.variants,
        images: s3Images,
        fallbackImageUrl,
        ingredients: (raw.ingredients ?? "").trim() || undefined,
        storage: (raw.storage ?? "").trim() || undefined,
        tags,
        sweetCategories,
        nutrition: [],
        availability: variantsParsed.variants.every((v) => v.stock === 0) ? "out_of_stock" : "in_stock",
        isBestseller: bestParsed.value,
        isFeatured: featParsed.value,
        visible: activeParsed.value,
        displayOrder: 100,
      });

      if (!validated.success) {
        for (const [k, msg] of Object.entries(fieldErrors(validated.error))) {
          errors.push(`${k}: ${msg}`);
        }
      } else {
        const vIds = validated.data.variants.map((v) => v.id);
        if (new Set(vIds).size !== vIds.length) {
          errors.push("Duplicate variant size IDs in variants");
        } else {
          candidate = validated.data;
        }
      }
    }

    if (errors.length > 0 || !candidate) {
      return {
        rowNumber,
        raw,
        changes: [],
        errors,
        status: "error",
      };
    }

    const slugMatch = bySlug.get(candidate.slug.toLowerCase());
    const skuMatch = candidate.sku ? bySku.get(candidate.sku.toUpperCase()) : undefined;
    if (slugMatch && skuMatch && slugMatch.productId !== skuMatch.productId) {
      return {
        rowNumber,
        raw,
        changes: [],
        errors: [`Conflict: slug "${candidate.slug}" belongs to ${slugMatch.name}, while SKU "${candidate.sku}" belongs to ${skuMatch.name}`],
        status: "error",
      };
    }

    const existing = slugMatch ?? skuMatch;
    if (existing) {
      const matchedBy = slugMatch ? "slug" : "sku";
      if (!params.allowUpdates) {
        return {
          rowNumber,
          raw,
          parsed: candidate,
          matchedProductId: existing.productId,
          matchedProductVersion: existing.version,
          matchedBy,
          changes: summarizeDiff(existing, candidate),
          errors: [`Existing product matched by ${matchedBy} (${existing.name}). Enable Update Mode to modify.`],
          status: "skipped_duplicate",
        };
      }
      return {
        rowNumber,
        raw,
        parsed: candidate,
        matchedProductId: existing.productId,
        matchedProductVersion: existing.version,
        matchedBy,
        changes: summarizeDiff(existing, candidate),
        errors: [],
        status: "ready_update",
      };
    }

    return {
      rowNumber,
      raw,
      parsed: candidate,
      changes: ["New product"],
      errors: [],
      status: "ready_create",
    };
  });

  return {
    fileName: params.fileName,
    totalRows: rows.length,
    rows,
    summary: {
      createCount: rows.filter((r) => r.status === "ready_create").length,
      updateCount: rows.filter((r) => r.status === "ready_update").length,
      skippedCount: rows.filter((r) => r.status === "skipped_duplicate").length,
      errorCount: rows.filter((r) => r.status === "error").length,
    },
  };
}

function styleHeaderRow(sheet: ExcelJS.Worksheet) {
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: "FFFFF9F0" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF650A16" } };
  row.height = 24;
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}

export async function buildProductTemplateWorkbook(categories: Pick<Category, "categoryId" | "name">[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "S.G.S King Foods Admin";
  const sheet = wb.addWorksheet("Products");
  sheet.columns = EXCEL_COLUMNS.map((col) => ({ header: col, key: col, width: col === "description" || col === "variants" ? 36 : 22 }));
  styleHeaderRow(sheet);

  sheet.addRow({
    productName: "Kadapa Dry Fruit Laddu",
    slug: "kadapa-dry-fruit-laddu",
    sku: "SGS-KDL-250",
    category: categories[0]?.categoryId ?? "traditional-laddus",
    shortDescription: "Rich handmade dry fruit laddus with pure cow ghee.",
    description: "Prepared in small batches using roasted almonds, cashews, dates, and cardamom.",
    sellingPrice: 399,
    mrp: 449,
    stock: 30,
    imageUrl: "/images/collections/traditional-laddus.svg",
    ingredients: "Almonds, Cashews, Dates, Cardamom, Ghee",
    storage: "Store in an airtight container in a cool, dry place.",
    isBestSeller: "true",
    isFeatured: "true",
    isActive: "true",
    tags: "festive, dry-fruits, handmade",
    variants: "250 g:399:449:30 | 500 g:749:849:20",
    sweetFilters: "laddus",
  });

  sheet.addRow({
    productName: "Forest Raw Honey",
    slug: "forest-raw-honey",
    sku: "SGS-FRH-500",
    category: "honey-blends",
    shortDescription: "Unprocessed wild forest honey.",
    description: "Harvested sustainably and packed hygienically in food-grade glass jars.",
    sellingPrice: 549,
    mrp: 629,
    stock: 25,
    imageUrl: "/images/collections/honey-blends.svg",
    ingredients: "100% Pure Natural Honey",
    storage: "Do not refrigerate. Keep tightly sealed.",
    isBestSeller: "false",
    isFeatured: "false",
    isActive: "true",
    tags: "natural, immunity",
    variants: "",
    sweetFilters: "",
  });

  const info = wb.addWorksheet("Instructions");
  info.columns = [
    { header: "Column", key: "col", width: 22 },
    { header: "Notes", key: "note", width: 70 },
  ];
  styleHeaderRow(info);
  const notes: [string, string][] = [
    ["productName", "Required. Product display name (2–120 characters)."],
    ["slug", "Required (or auto-derived from productName). Lowercase letters, numbers, hyphens."],
    ["sku", "Optional unique SKU (2–40 chars, uppercase letters/numbers/-/_)."],
    ["category", `Required. Use category ID or exact category name. Available: ${categories.map((c) => `${c.categoryId} (${c.name})`).join("; ")}`],
    ["sellingPrice", "Required unless variants column is provided. Whole rupees (integer)."],
    ["mrp", "Optional original price (whole rupees >= sellingPrice)."],
    ["stock", "Optional whole-number stock quantity."],
    ["imageUrl", "Optional S3 media key (media/products/...) or built-in /images/... path."],
    ["variants", "Optional multi-size format: \"250 g:269:299:20 | 500 g:499:579:15\" (label:price:mrp:stock) or JSON array."],
    ["isBestSeller / isFeatured / isActive", "true or false (defaults: false, false, true)."],
    ["sweetFilters", "Optional comma-separated values: chikkis, laddus, traditional-sweets, jaggery-treats."],
  ];
  notes.forEach(([col, note]) => info.addRow({ col, note }));

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}

export async function buildProductsExportWorkbook(
  rows: MergedAdminProductRow[],
  categories: Pick<Category, "categoryId" | "name">[],
  fullProductsById: Map<string, Product>,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "S.G.S King Foods Admin";
  const sheet = wb.addWorksheet("Products");
  const exportCols = [...EXCEL_COLUMNS, "source", "productId", "availability"] as const;
  sheet.columns = exportCols.map((col) => ({
    header: col,
    key: col,
    width: col === "description" || col === "variants" ? 36 : 20,
  }));
  styleHeaderRow(sheet);

  const catName = new Map(categories.map((c) => [c.categoryId, c.name]));

  for (const row of rows) {
    const full = row.productId ? fullProductsById.get(row.productId) : undefined;
    const first = row.variants[0];
    const variantsEncoded = row.variants
      .map((v) => `${v.label}:${v.price}:${v.mrp ?? ""}:${v.stock ?? ""}`)
      .join(" | ");

    sheet.addRow({
      productName: row.name,
      slug: row.slug,
      sku: row.sku,
      category: catName.get(row.categoryId) ?? row.categoryId,
      shortDescription: full?.shortDescription ?? "",
      description: full?.description ?? "",
      sellingPrice: first?.price ?? 0,
      mrp: first?.mrp ?? "",
      stock: first?.stock ?? "",
      imageUrl: row.images.length > 0 ? row.images.join(", ") : row.fallbackImageUrl ?? "",
      ingredients: full?.ingredients ?? "",
      storage: full?.storage ?? "",
      isBestSeller: String(row.isBestseller),
      isFeatured: String(row.isFeatured),
      isActive: String(row.visible),
      tags: (full?.tags ?? []).join(", "),
      variants: variantsEncoded,
      sweetFilters: (row.sweetCategories ?? []).join(", "),
      source: row.source,
      productId: row.productId ?? "",
      availability: row.availability,
    });
  }

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}

export async function buildImportErrorReportWorkbook(
  errorRows: { rowNumber: number; productName: string; slug: string; sku: string; status: string; errors: string[] }[],
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("Import Errors");
  sheet.columns = [
    { header: "Row #", key: "rowNumber", width: 10 },
    { header: "Product Name", key: "productName", width: 28 },
    { header: "Slug", key: "slug", width: 26 },
    { header: "SKU", key: "sku", width: 22 },
    { header: "Status", key: "status", width: 18 },
    { header: "Reasons / Errors", key: "errors", width: 64 },
  ];
  styleHeaderRow(sheet);
  for (const r of errorRows) {
    sheet.addRow({
      rowNumber: r.rowNumber,
      productName: r.productName,
      slug: r.slug,
      sku: r.sku,
      status: r.status,
      errors: r.errors.join("; "),
    });
  }
  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}
