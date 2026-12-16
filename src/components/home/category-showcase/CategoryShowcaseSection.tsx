import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { LeafSprig } from "@/components/decor/Ornaments";
import { getStorefrontCatalogData } from "@/lib/server/storefront-catalog";
import { selectCategoryShowcase } from "@/lib/storefront/category-showcase";

import { CategoryShowcaseBrowser } from "./CategoryShowcaseBrowser";

type Props = {
  id: string;
  eyebrow: string;
  /** One category, or several shown together in one carousel. */
  categorySlugs: string | readonly string[];
  /** Section title; defaults to the (first) category's name from Admin. */
  title?: string;
  /** Subtitle; defaults to the (first) category's tagline from Admin. */
  tagline?: string;
};

/**
 * Homepage section for one or more product categories, driven entirely by the
 * catalogue (Admin → Products / Categories): products, prices, sizes, images,
 * stock and category names. Hidden when none of its categories is live.
 */
export async function CategoryShowcaseSection({ id, eyebrow, categorySlugs, title, tagline }: Props) {
  const showcase = selectCategoryShowcase(await getStorefrontCatalogData(), categorySlugs);
  if (!showcase) return null;
  const { category, categories, items, cards } = showcase;
  const heading = title ?? category.name;
  const subtitle = tagline ?? category.tagline;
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
            {heading}
          </h2>
          {subtitle && <p className="mt-2 text-balance font-display text-[1.1rem] italic text-umber sm:text-[1.3rem]">{subtitle}</p>}
          <div aria-hidden="true" className="mx-auto mt-4 flex items-center justify-center gap-2">
            <span className="h-px w-10 bg-gold/60" />
            <span className="size-1.5 rotate-45 bg-gold" />
            <span className="h-px w-10 bg-gold/60" />
          </div>
        </header>

        <div className="mx-auto mt-6 max-w-[1280px] sm:mt-7">
          {items.length > 0 ? (
            <CategoryShowcaseBrowser label={heading} products={cards} catalogItems={items} />
          ) : (
            <p className="mx-auto max-w-md rounded-2xl border border-dashed border-gold/50 bg-ivory/70 px-6 py-8 text-center font-display text-lg text-umber">
              New {heading.toLowerCase()} are coming soon.
            </p>
          )}
          <div className="mt-8 flex flex-wrap justify-center gap-3 sm:mt-10 sm:gap-4">
            {categories.map((c) => (
              <Link
                key={c.slug}
                href={`/categories/${c.slug}`}
                className="group inline-flex h-12 items-center gap-2.5 rounded-xl border-[1.5px] border-burgundy bg-ivory/70 px-7 font-display text-[1.1rem] font-semibold text-burgundy transition-all duration-300 hover:-translate-y-0.5 hover:bg-burgundy hover:text-ivory"
              >
                {categories.length > 1 ? `Shop ${c.name}` : items.length > 0 ? `View all ${c.name}` : `Browse ${c.name}`}
                <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
