"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import { CollectionCard } from "@/components/home/collections/CollectionCard";
import type { Category } from "@/content/categories";
import { useMovingCarousel } from "@/hooks/useMovingCarousel";
import { cardDistance, rowTransform } from "@/lib/gallery-carousel";

/** `--w` is one card plus its gap: ≈1.8 cards in view on phones, 2.5–3 tablet, 4.5 laptop, 5.5 desktop. */
const cardPitch = "[--w:56cqw] sm:[--w:40cqw] md:[--w:34cqw] lg:[--w:22.2cqw] xl:[--w:18.2cqw]";
const imageSizes = "(min-width: 1600px) 270px, (min-width: 1280px) 17vw, (min-width: 1024px) 21vw, (min-width: 768px) 32vw, (min-width: 640px) 38vw, 52vw";
/** Enough cards to fill the widest layout with no gap; short lists are repeated. */
const MIN_CARDS = 8;

const arrow =
  "grid size-11 cursor-pointer place-items-center rounded-full border border-gold/50 bg-ivory/95 text-burgundy shadow-[0_8px_20px_-10px_rgba(101,10,22,0.55)] transition-colors duration-300 hover:border-burgundy hover:bg-burgundy hover:text-ivory sm:absolute sm:top-1/2 sm:z-10 sm:-translate-y-1/2";

/**
 * Continuously moving row of category cards. With reduced motion it becomes a
 * plain, centred grid of the same cards.
 */
export function RelatedCategoriesCarousel({ categories }: { categories: readonly Category[] }) {
  const copies = categories.length > 0 ? Math.ceil(MIN_CARDS / categories.length) : 0;
  const cards = Array.from({ length: copies }, () => categories).flat();
  const count = cards.length;
  const { frameRef, listRef, step, goTo, regionProps, dragProps } = useMovingCarousel({ count, path: "row", stepMs: 5200 });

  return (
    <div role="region" aria-roledescription="carousel" aria-label="Related categories" className="relative" {...regionProps}>
      <div
        ref={frameRef}
        className="@container touch-pan-y select-none overflow-x-clip [mask-image:linear-gradient(to_right,transparent,#000_4%,#000_96%,transparent)] motion-reduce:[mask-image:none]"
        {...dragProps}
      >
        {/* Every card shares one grid cell and is moved from there, so the row is as tall as its tallest card. */}
        <ul
          ref={listRef}
          className={`grid justify-items-center py-5 motion-reduce:flex motion-reduce:flex-wrap motion-reduce:justify-center motion-reduce:gap-y-6 ${cardPitch}`}
        >
          {cards.map((category, index) => {
            const repeat = index >= categories.length;
            return (
              <li
                key={index}
                aria-hidden={repeat || undefined}
                onFocus={(e) => e.target.matches(":focus-visible") && goTo(index)}
                className={`w-(--w) px-1.5 [grid-area:1/1] will-change-transform sm:px-2.5 xl:px-3 motion-reduce:transform-none! motion-reduce:will-change-auto ${repeat ? "motion-reduce:hidden" : ""}`}
                style={{ transform: rowTransform(cardDistance(index, 0, count)) }}
              >
                <CollectionCard category={category} sizes={imageSizes} tabIndex={repeat ? -1 : undefined} />
              </li>
            );
          })}
        </ul>
      </div>

      <div className="mt-1 flex justify-center gap-4 motion-reduce:hidden sm:contents">
        <button type="button" onClick={() => step(-1)} aria-label="Previous category" className={`${arrow} sm:left-3 lg:left-5`}>
          <ChevronLeft aria-hidden="true" className="size-5" strokeWidth={1.8} />
        </button>
        <button type="button" onClick={() => step(1)} aria-label="Next category" className={`${arrow} sm:right-3 lg:right-5`}>
          <ChevronRight aria-hidden="true" className="size-5" strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}
