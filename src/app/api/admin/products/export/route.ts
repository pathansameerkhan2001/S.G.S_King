import { NextResponse } from "next/server";

import { categories as staticCategories } from "@/content/categories";
import { matchesQ } from "@/components/admin/ui";
import { buildProductsExportWorkbook } from "@/lib/admin/product-excel";
import { getAdminSession } from "@/lib/server/auth";
import { actionError } from "@/lib/server/load";
import { listCategories, listProducts } from "@/lib/server/repo/catalog";
import { readDoc } from "@/lib/server/repo/documents";
import { mergeProductsForAdmin } from "@/lib/storefront/catalog-merge";

export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? undefined;
  const category = searchParams.get("category") ?? "";
  const status = searchParams.get("status") ?? "";

  try {
    const [dynamoProducts, dynamoCategories, settingsDoc] = await Promise.all([
      listProducts(),
      listCategories(),
      readDoc("settings"),
    ]);
    const categories =
      dynamoCategories.length > 0
        ? dynamoCategories
        : staticCategories.map((c) => ({ categoryId: c.slug, name: c.name }));
    const catName = new Map(categories.map((c) => [c.categoryId, c.name]));

    const allRows = mergeProductsForAdmin(dynamoProducts, settingsDoc.data?.suppressedStaticSlugs ?? []);
    const filtered = allRows.filter((p) => {
      if (!matchesQ(q, p.name, p.slug, p.sku, catName.get(p.categoryId))) return false;
      if (category && p.categoryId !== category) return false;
      if (status === "visible" && !p.visible) return false;
      if (status === "hidden" && p.visible) return false;
      if (status === "bestseller" && !p.isBestseller) return false;
      if (status === "out_of_stock" && p.availability !== "out_of_stock") return false;
      if (status === "low_stock" && p.availability !== "low_stock") return false;
      return true;
    });

    const fullById = new Map(dynamoProducts.map((p) => [p.productId, p]));
    const buffer = await buildProductsExportWorkbook(filtered, categories, fullById);

    const suffix = status || category ? "-filtered" : "-all";
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="sgs-king-products${suffix}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return NextResponse.json({ error: actionError(e).message }, { status: 500 });
  }
}
