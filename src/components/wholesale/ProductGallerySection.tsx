import { Mandala } from "@/components/decor/Ornaments";
import { RevealDivider } from "@/components/heritage/RevealDivider";
import { wholesaleGallery } from "@/content/wholesale-gallery";

import { ProductGalleryCarousel } from "./ProductGalleryCarousel";

/** Moving showcase of the original product photos, shown under the distributor enquiry form. */
export function ProductGallerySection() {
  const { eyebrow, title, description, photos } = wholesaleGallery;
  return (
    <section aria-labelledby="product-range" className="heritage-paper relative isolate overflow-hidden border-t border-gold/25">
      <Mandala className="pointer-events-none absolute -left-20 -top-20 -z-10 size-52 text-gold opacity-30 sm:-left-28 sm:-top-28 sm:size-80" />
      <Mandala className="pointer-events-none absolute -right-20 -top-20 -z-10 size-52 text-gold opacity-30 sm:-right-28 sm:-top-28 sm:size-80" />
      <div className="mx-auto w-full max-w-[1400px] px-4 py-10 sm:px-8 sm:py-14 lg:px-10 lg:py-16">
        <header className="mx-auto max-w-3xl text-center">
          <p className="flex items-center justify-center gap-4 font-sans text-[1.17rem] font-bold uppercase tracking-[0.06em] text-gold-deep">
            <span aria-hidden="true" className="h-px w-12 bg-gold sm:w-24" />
            {eyebrow}
            <span aria-hidden="true" className="h-px w-12 bg-gold sm:w-24" />
          </p>
          <h2
            id="product-range"
            className="mt-2 text-balance font-display text-[1.9rem] font-bold leading-tight text-burgundy sm:text-[2.4rem] lg:text-[2.75rem]"
          >
            {title}
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-pretty font-sans text-[0.98rem] leading-relaxed text-ink/85 sm:text-[1.05rem]">
            {description}
          </p>
          <RevealDivider className="mt-4" />
        </header>
        <div className="mt-7 sm:mt-9">
          <ProductGalleryCarousel photos={photos} />
        </div>
      </div>
    </section>
  );
}
