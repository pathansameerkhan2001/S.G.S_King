"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { SWEET_QUICK_VIEW_TITLE_ID, SweetQuickView } from "@/components/home/sweets/SweetQuickView";
import { ProductCarousel } from "@/components/product/ProductCarousel";
import { QuickViewDialog } from "@/components/product/QuickViewDialog";
import { SweetProductCard } from "@/components/product/SweetProductCard";
import type { SweetProduct } from "@/content/sweets";
import type { CatalogItem } from "@/lib/catalog";
import { registerCatalogItems } from "@/lib/catalog-runtime";

/** Carousel + quick view for a single-category homepage section (same cards as Sweets & Chikkis). */
export function CategoryShowcaseBrowser({ label, products, catalogItems }: { label: string; products: SweetProduct[]; catalogItems: CatalogItem[] }) {
  const [quickView, setQuickView] = useState<SweetProduct | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (catalogItems.length) registerCatalogItems(catalogItems);
  }, [catalogItems]);

  const openQuickView = useCallback((product: SweetProduct, trigger: HTMLButtonElement) => {
    triggerRef.current = trigger;
    setQuickView(product);
  }, []);
  const closeQuickView = useCallback(() => {
    setQuickView(null);
    triggerRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <>
      <ProductCarousel
        label={label}
        items={products.map((product) => ({ key: product.id, node: <SweetProductCard product={product} onQuickView={openQuickView} /> }))}
      />
      <QuickViewDialog open={quickView !== null} onClose={closeQuickView} labelledBy={SWEET_QUICK_VIEW_TITLE_ID}>
        {quickView && <SweetQuickView key={quickView.id} product={quickView} />}
      </QuickViewDialog>
    </>
  );
}
