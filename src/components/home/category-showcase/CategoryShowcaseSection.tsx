import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { LeafSprig } from "@/components/decor/Ornaments";
import { getStorefrontCatalogData } from "@/lib/server/storefront-catalog";
import { selectCategoryShowcase } from "@/lib/storefront/category-showcase";

import { CategoryShowcaseBrowser } from "./CategoryShowcaseBrowser";

/**
 * Homepage section for one product category, driven entirely by the catalogue
 * (Admin → Products / Categories): products, prices, images and the category's
 * name and tagline. Hidden when the category itself is not live.
 */
export async function CategoryShowcaseSection({ categorySlug, eyebrow, id }: { categorySlug: string; eyebrow: string; id: string }) {
  const showcase = selectCategoryShowcase(await getStorefrontCatalogData(), categorySlug);
  if (!showcase) return null;
  const { category, items, cards } = showcase;
  const headingId = `${id}-heading`;

  return (
    <section
      aria-labelledby={headingId}
      className="relative isolate overflow-hidden bg-gradient-to-b from-ivory to-cream pb-14 pt-6 sm:pb-16 sm:pt-8 lg:pb-20 lg:pt-10"
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/45 to-transparent" />
      <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-10 xl:px-16">
        <header className="mx-auto max-w-2xl pt-4 text-center sm:pt-6">
          <p className="inline-flex items-center gap-2.5 font-sans text-[0.72rem] font-semibold uppercase tracking-[0.24em] text-umber sm:text-xs">
            <LeafSprig className="h-3 w-5 text-gold-deep" />
            {eyebrow}
            <LeafSprig className="h-3 w-5 text-gold-deep" />
          </p>
          <h2 id={headingId} className="mt-2 font-display text-[2.3rem] font-bold leading-[1.05] tracking-[-0.01em] text-burgundy sm:text-5xl lg:text-[3.4rem]">
            {category.name}
          </h2>
          {category.tagline && <p className="mt-2 text-balance font-display text-[1.1rem] italic text-umber sm:text-[1.3rem]">{category.tagline}</p>}
          <div aria-hidden="true" className="mx-auto mt-4 flex items-center justify-center gap-2">
            <span className="h-px w-10 bg-gold/60" />
            <span className="size-1.5 rotate-45 bg-gold" />
            <span className="h-px w-10 bg-gold/60" />
          </div>
        </header>

        <div className="mx-auto mt-6 max-w-[1280px] sm:mt-7">
          {items.length > 0 ? (
            <CategoryShowcaseBrowser label={category.name} products={cards} catalogItems={items} />
          ) : (
            <p className="mx-auto max-w-md rounded-2xl border border-dashed border-gold/50 bg-ivory/70 px-6 py-8 text-center font-display text-lg text-umber">
              New {category.name.toLowerCase()} are coming soon.
            </p>
          )}
          <div className="mt-8 text-center sm:mt-10">
            <Link
              href={`/categories/${category.slug}`}
              className="group inline-flex h-12 items-center gap-2.5 rounded-xl border-[1.5px] border-burgundy bg-ivory/70 px-7 font-display text-[1.1rem] font-semibold text-burgundy transition-all duration-300 hover:-translate-y-0.5 hover:bg-burgundy hover:text-ivory"
            >
              {items.length > 0 ? `View all ${category.name}` : `Browse ${category.name}`}
              <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
