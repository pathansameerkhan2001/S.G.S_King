"use client";

import { useEffect, useRef, type CSSProperties } from "react";

import { BestSellerProductCard } from "@/components/product/BestSellerProductCard";
import type { Product } from "@/content/products";
import { useScrollReveal } from "@/hooks/useScrollReveal";
import type { CatalogItem } from "@/lib/catalog";
import { registerCatalogItems } from "@/lib/catalog-runtime";

/** 2 columns on mobile/tablet, 4 from `lg`. Cards stretch to equal heights. */
export function BestSellersGrid({
  products,
  catalogItems,
}: {
  products: Product[];
  catalogItems?: CatalogItem[];
}) {
  const listRef = useRef<HTMLUListElement>(null);
  useScrollReveal(listRef, 0.2);

  useEffect(() => {
    if (catalogItems?.length) registerCatalogItems(catalogItems);
  }, [catalogItems]);

  return (
    <ul ref={listRef} className="grid grid-cols-2 gap-3 min-[400px]:gap-4 sm:gap-6 lg:grid-cols-4 lg:gap-5 xl:gap-7">
      {products.map((product, index) => (
        <li
          key={product.id}
          data-reveal="up"
          style={{ "--reveal-delay": `${(index % 4) * 0.08}s` } as CSSProperties}
          className="min-w-0"
        >
          <BestSellerProductCard product={product} />
        </li>
      ))}
    </ul>
  );
}
