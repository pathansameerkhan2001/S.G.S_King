import type { Metadata } from "next";
import { Suspense } from "react";

import { ProductImportClient } from "@/components/admin/ProductImportClient";
import { AdminLoading, AdminPageHeader } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Import Products" };

async function Gate() {
  await requireAdmin("/admin/products/import");
  return <ProductImportClient />;
}

export default function ImportProductsPage() {
  return (
    <>
      <AdminPageHeader
        title="Import Products from Excel / CSV"
        description="Bulk-create or explicitly update products with row-by-row validation, duplicate SKU/slug detection, and downloadable error reports."
        crumbs={[{ label: "Products", href: "/admin/products" }, { label: "Import" }]}
      />
      <Suspense fallback={<AdminLoading label="Loading importer" />}>
        <Gate />
      </Suspense>
    </>
  );
}
