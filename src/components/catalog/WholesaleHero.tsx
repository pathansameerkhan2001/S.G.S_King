import { getImageProps } from "next/image";

import { LeafSprig } from "@/components/decor/Ornaments";
import { wholesaleHero } from "@/content/wholesale";

/**
 * Full-bleed photographic hero for the Wholesale & Distribution category.
 *
 * - xl and up: text sits on the empty left side of the full scene.
 * - Below xl: text stacks above a crop of the product photography so the
 *   copy never covers the jars, and the photo is shown uncropped.
 *
 * A single <picture> serves both crops, so each device downloads one image.
 * It contains no buttons or CTA links.
 */
export function WholesaleHero() {
  const { eyebrow, title, description, image } = wholesaleHero;
  const common = { alt: image.alt, quality: 75, sizes: "100vw" } as const;

  const {
    props: { srcSet: desktopSrcSet },
  } = getImageProps({ ...common, ...image.desktop });
  const {
    props: { srcSet: mobileSrcSet, ...imgProps },
  } = getImageProps({ ...common, ...image.mobile });

  return (
    <section
      aria-labelledby="page-title"
      className="relative isolate overflow-hidden border-b border-gold/30 bg-[#311606] xl:h-[clamp(480px,36vw,680px)]"
    >
      {/* Warm glow behind the stacked text on smaller screens. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[70%] bg-[radial-gradient(ellipse_at_20%_0%,rgba(199,149,67,0.18),transparent_65%)] xl:hidden"
      />

      <div className="mx-auto w-full max-w-[1400px] px-5 pb-6 pt-10 sm:px-8 sm:pb-8 sm:pt-14 lg:px-10 xl:flex xl:h-full xl:max-w-none xl:items-center xl:py-0 xl:pl-[6.5vw] xl:pr-0">
        <div className="max-w-[34rem] xl:max-w-[29vw]">
          <p className="flex items-center gap-3 font-sans text-[0.7rem] font-semibold uppercase tracking-[0.24em] text-gold-soft sm:text-xs xl:text-[0.8rem]">
            <span aria-hidden="true" className="h-px w-6 bg-gold sm:w-8" />
            <LeafSprig className="h-3.5 w-5 text-gold" />
            {eyebrow}
            <LeafSprig className="h-3.5 w-5 text-gold" />
            <span aria-hidden="true" className="h-px w-6 bg-gold sm:w-8" />
          </p>
          <h1
            id="page-title"
            className="mt-4 text-balance font-display text-[2.6rem] font-bold leading-[1.02] tracking-[-0.01em] text-[#f6e6c6] [text-shadow:0_2px_18px_rgba(0,0,0,0.35)] sm:mt-5 sm:text-[3.4rem] xl:text-[min(4.3vw,5.4rem)]"
          >
            {title}
          </h1>
          <p className="mt-4 text-pretty font-display text-[1.12rem] leading-relaxed text-[#f3e4c8]/90 sm:mt-5 sm:text-[1.3rem] xl:text-[clamp(1.2rem,1.4vw,1.6rem)]">
            {description}
          </p>
        </div>
      </div>

      <div className="relative xl:absolute xl:inset-0 xl:-z-10">
        <picture>
          <source media="(min-width: 1280px)" srcSet={desktopSrcSet} />
          <img
            {...imgProps}
            srcSet={mobileSrcSet}
            alt={image.alt}
            fetchPriority="high"
            loading="eager"
            decoding="async"
            className="block h-auto w-full xl:h-full xl:object-cover xl:object-center"
          />
        </picture>
        {/* Blend the stacked photo into the text area (below xl). */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-[#311606] to-transparent xl:hidden"
        />
        {/* Keep the copy legible over the full scene (xl and up). */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-[#2a1205]/80 via-[#2a1205]/35 via-45% to-transparent to-65% xl:block"
        />
      </div>
    </section>
  );
}
