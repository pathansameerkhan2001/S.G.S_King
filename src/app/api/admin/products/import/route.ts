import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

import { categories as staticCategories } from "@/content/categories";
import {
  parseSpreadsheetBuffer,
  validateAndPreviewProductRows,
} from "@/lib/admin/product-excel";
import { getAdminSession, isSameOrigin } from "@/lib/server/auth";
import { actionError } from "@/lib/server/load";
import {
  createProduct,
  ensureStorefrontCategories,
  listCategories,
  listProducts,
  updateProduct,
} from "@/lib/server/repo/catalog";
import { verifyMediaObject } from "@/lib/server/repo/media";

const MAX_SPREADSHEET_BYTES = 8 * 1024 * 1024;

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await isSameOrigin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart upload." }, { status: 400 });
  }

  const file = form.get("file");
  const mode = String(form.get("mode") ?? "preview");
  const allowUpdates = String(form.get("allowUpdates") ?? "false") === "true";

  if (!(file instanceof File)) return NextResponse.json({ error: "Please select an .xlsx or .csv file." }, { status: 400 });
  if (file.size === 0) return NextResponse.json({ error: "The uploaded file is empty." }, { status: 400 });
  if (file.size > MAX_SPREADSHEET_BYTES) return NextResponse.json({ error: "File must be 8 MB or smaller." }, { status: 400 });

  const lower = file.name.toLowerCase();
  if (!lower.endsWith(".xlsx") && !lower.endsWith(".csv")) {
    return NextResponse.json({ error: "Only .xlsx and .csv files are supported." }, { status: 400 });
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const rawRows = await parseSpreadsheetBuffer(buffer, file.name);
    if (rawRows.length === 0) {
      return NextResponse.json({ error: "No product rows found below the header row." }, { status: 400 });
    }
    if (rawRows.length > 500) {
      return NextResponse.json({ error: "A single import supports up to 500 rows." }, { status: 400 });
    }

    const [existingProducts, dynamoCategories] = await Promise.all([listProducts(), listCategories()]);
    const categories =
      dynamoCategories.length > 0
        ? dynamoCategories
        : staticCategories.map((c) => ({ categoryId: c.slug, name: c.name }));

    const preview = validateAndPreviewProductRows({
      fileName: file.name,
      rawRows,
      existingProducts,
      categories,
      allowUpdates,
    });

    if (mode !== "commit") {
      return NextResponse.json({ preview }, { headers: { "Cache-Control": "no-store" } });
    }

    // Commit mode: ensure static categories exist in DynamoDB if referenced
    await ensureStorefrontCategories();

    let created = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    const errorReportRows: {
      rowNumber: number;
      productName: string;
      slug: string;
      sku: string;
      status: string;
      errors: string[];
    }[] = [];

    for (const row of preview.rows) {
      if (row.status === "skipped_duplicate") {
        skipped++;
        errorReportRows.push({
          rowNumber: row.rowNumber,
          productName: row.raw.productName ?? "",
          slug: row.raw.slug ?? "",
          sku: row.raw.sku ?? "",
          status: "Skipped (duplicate)",
          errors: row.errors,
        });
        continue;
      }

      if (row.status === "error" || !row.parsed) {
        failed++;
        errorReportRows.push({
          rowNumber: row.rowNumber,
          productName: row.raw.productName ?? "",
          slug: row.raw.slug ?? "",
          sku: row.raw.sku ?? "",
          status: "Failed validation",
          errors: row.errors,
        });
        continue;
      }

      try {
        for (const key of row.parsed.images) {
          const valid = await verifyMediaObject(key, "image");
          if (!valid) {
            throw new Error(`Image "${key}" does not exist in S3.`);
          }
        }

        if (row.status === "ready_update" && row.matchedProductId && row.matchedProductVersion) {
          await updateProduct(row.matchedProductId, row.parsed, row.matchedProductVersion);
          updated++;
        } else {
          await createProduct(row.parsed);
          created++;
        }
      } catch (e) {
        failed++;
        errorReportRows.push({
          rowNumber: row.rowNumber,
          productName: row.parsed.name,
          slug: row.parsed.slug,
          sku: row.parsed.sku ?? "",
          status: "Failed write",
          errors: [e instanceof Error ? e.message : "Failed to save to DynamoDB"],
        });
      }
    }

    if (created > 0 || updated > 0) {
      revalidateTag("catalog", { expire: 0 });
      revalidateTag("products", { expire: 0 });
      revalidateTag("categories", { expire: 0 });
      revalidatePath("/admin/products");
      revalidatePath("/admin");
      revalidatePath("/", "layout");
      revalidatePath("/shop");
      revalidatePath("/search");
      revalidatePath("/api/catalog");
      revalidatePath("/sitemap.xml");
    }

    return NextResponse.json(
      {
        result: { created, updated, skipped, failed, errorReportRows },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return NextResponse.json({ error: actionError(e).message }, { status: 400 });
  }
}
