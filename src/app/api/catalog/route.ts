import { connection, NextResponse } from "next/server";

import { getStorefrontCatalogData } from "@/lib/server/storefront-catalog";

export async function GET() {
  await connection();
  const { items, categories } = await getStorefrontCatalogData();
  return NextResponse.json(
    {
      items,
      categories: categories.map((c) => ({ slug: c.slug, name: c.name })),
    },
    {
      headers: {
        "Cache-Control": "public, max-age=0, must-revalidate",
      },
    },
  );
}
