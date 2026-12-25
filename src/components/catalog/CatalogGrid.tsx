import type { CatalogItem } from "@/lib/catalog";

import { CatalogProductCard } from "./CatalogProductCard";

/** Products on screen when the shop opens: one desktop row, or one and a half phone rows. */
export const SHOP_EAGER_COUNT = 3;

type CatalogGridProps = {
  items: CatalogItem[];
  /** Columns at large widths: 3 when beside a filter sidebar, 4 full width. */
  columns?: 3 | 4;
  label?: string;
  /** How many leading cards are on screen when the page opens (their photos load first). */
  eagerCount?: number;
};

export function CatalogGrid({ items, columns = 4, label, eagerCount = 0 }: CatalogGridProps) {
  return (
    <ul
      aria-label={label}
      className={`grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-5 ${
        columns === 4 ? "lg:grid-cols-3 xl:grid-cols-4" : "lg:grid-cols-3"
      } xl:gap-6`}
    >
      {items.map((item, index) => (
        <li key={item.key} className="min-w-0">
          <CatalogProductCard item={item} eager={index < eagerCount} />
        </li>
      ))}
    </ul>
  );
}
