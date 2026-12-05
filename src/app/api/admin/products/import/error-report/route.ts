import { NextResponse } from "next/server";
import { z } from "zod";

import { buildImportErrorReportWorkbook } from "@/lib/admin/product-excel";
import { getAdminSession, isSameOrigin } from "@/lib/server/auth";

const bodySchema = z.object({
  rows: z
    .array(
      z.object({
        rowNumber: z.number().int().min(1),
        productName: z.string().max(200),
        slug: z.string().max(120),
        sku: z.string().max(60),
        status: z.string().max(60),
        errors: z.array(z.string().max(400)).max(20),
      }),
    )
    .max(500),
});

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await isSameOrigin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  let parsedBody: z.infer<typeof bodySchema>;
  try {
    const json = await request.json();
    const res = bodySchema.safeParse(json);
    if (!res.success) return NextResponse.json({ error: "Invalid report payload." }, { status: 400 });
    parsedBody = res.data;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const buffer = await buildImportErrorReportWorkbook(parsedBody.rows);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="sgs-king-import-errors.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
