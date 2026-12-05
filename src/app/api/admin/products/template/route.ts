import { NextResponse } from "next/server";

import { categories as staticCategories } from "@/content/categories";
import { buildProductTemplateWorkbook } from "@/lib/admin/product-excel";
import { getAdminSession } from "@/lib/server/auth";
import { actionError } from "@/lib/server/load";
import { listCategories } from "@/lib/server/repo/catalog";

export async function GET() {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    let categories: { categoryId: string; name: string }[] = [];
    try {
      categories = await listCategories();
    } catch {
      categories = [];
    }
    if (categories.length === 0) {
      categories = staticCategories.map((c) => ({ categoryId: c.slug, name: c.name }));
    }

    const buffer = await buildProductTemplateWorkbook(categories);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="sgs-king-products-template.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return NextResponse.json({ error: actionError(e).message }, { status: 500 });
  }
}
