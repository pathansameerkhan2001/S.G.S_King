"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";

import { GALLERY_IMAGE } from "@/content/wholesale-gallery";
import { useMovingCarousel } from "@/hooks/useMovingCarousel";
import { cardDistance, cardTransform } from "@/lib/gallery-carousel";

type Photo = { readonly src: string; readonly alt: string };

/** Centre-card width: ≈1.5 cards in view on mobile, ≈3.5 tablet, ≈5 laptop, ≈7 desktop. */
const cardWidth = "[--w:64cqw] sm:[--w:40cqw] md:[--w:28cqw] lg:[--w:20cqw] xl:[--w:15.5cqw]";
const imageSizes = "(min-width: 1280px) 210px, (min-width: 1024px) 20vw, (min-width: 768px) 28vw, (min-width: 640px) 40vw, 60vw";

/** Each dot stands for two neighbouring products, which keeps dots large enough to tap on phones. */
const PER_DOT = 2;

/** On phones the arrows sit beside the dots so they never cover the packaging. */
const arrow =
  "absolute top-full z-10 mt-3 grid size-11 sm:top-1/2 sm:mt-0 sm:-translate-y-1/2 cursor-pointer place-items-center rounded-full border border-gold/50 bg-ivory/95 text-burgundy shadow-[0_8px_20px_-8px_rgba(101,10,22,0.55)] transition-colors duration-300 hover:border-burgundy hover:bg-burgundy hover:text-ivory lg:size-12";

export function ProductGalleryCarousel({ photos }: { photos: readonly Photo[] }) {
  const count = photos.length;
  // Photos waiting outside the frame are fetched once the gallery is nearly on screen (`seen`).
  const { frameRef, listRef, active, seen, step, goTo, regionProps, dragProps } = useMovingCarousel({ count, trackActive: true });

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="SGS King Foods product photos"
      className="relative"
      {...regionProps}
    >
      <div className="relative rounded-[1.75rem] border border-gold/70 bg-gradient-to-b from-ivory to-cream-deep/60 shadow-soft sm:rounded-[2.25rem]">
        <div
          ref={frameRef}
          className="@container cursor-grab touch-pan-y select-none overflow-hidden rounded-[inherit] pb-10 pt-7 active:cursor-grabbing sm:pb-12 sm:pt-9"
          {...dragProps}
        >
          <ul ref={listRef} className={`relative h-[calc(var(--w)*4/3)] ${cardWidth}`}>
            {photos.map((photo, index) => (
              <li
                key={photo.src}
                aria-roledescription="slide"
                aria-label={`${index + 1} of ${count}`}
                className="absolute left-[calc(50%-var(--w)/2)] top-0 w-(--w) origin-[50%_62%] will-change-transform"
                style={{ transform: cardTransform(cardDistance(index, 0, count)) }}
              >
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  width={GALLERY_IMAGE.width}
                  height={GALLERY_IMAGE.height}
                  sizes={imageSizes}
                  loading={seen ? "eager" : "lazy"}
                  draggable={false}
                  className="aspect-[3/4] w-full rounded-2xl bg-cream object-contain shadow-card ring-1 ring-gold/60"
                />
              </li>
            ))}
          </ul>
        </div>

        <button type="button" onClick={() => step(-1)} aria-label="Previous product" className={`${arrow} left-0 sm:left-2 lg:left-3`}>
          <ChevronLeft aria-hidden="true" className="size-5" strokeWidth={2} />
        </button>
        <button type="button" onClick={() => step(1)} aria-label="Next product" className={`${arrow} right-0 sm:right-2 lg:right-3`}>
          <ChevronRight aria-hidden="true" className="size-5" strokeWidth={2} />
        </button>
      </div>

      <div className="mt-3 flex h-11 items-center justify-center">
        {Array.from({ length: Math.ceil(count / PER_DOT) }, (_, dot) => {
          const first = dot * PER_DOT;
          const current = Math.floor(active / PER_DOT) === dot;
          return (
            <button
              key={dot}
              type="button"
              onClick={() => goTo(first)}
              aria-label={`Go to product ${first + 1} of ${count}`}
              aria-current={current ? "true" : undefined}
              className="group grid size-7 cursor-pointer place-items-center rounded-full sm:size-9"
            >
              <span
                className={`size-2.5 rounded-full transition-colors duration-300 ${current ? "bg-burgundy" : "bg-gold-soft group-hover:bg-gold"}`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
