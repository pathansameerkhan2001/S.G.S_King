import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CatalogBrowser } from "@/components/catalog/CatalogBrowser";
import { CategoryPhotoHero } from "@/components/catalog/CategoryPhotoHero";
import { PageHero } from "@/components/ui/PageHero";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { DistributorEnquiryForm } from "@/components/wholesale/DistributorEnquiryForm";
import { ProductGallerySection } from "@/components/wholesale/ProductGallerySection";
import { categories as staticCategories, categoryHref } from "@/content/categories";
import {
  getStorefrontCatalogData,
  getStorefrontCategory,
  getStorefrontItemsInCategory,
} from "@/lib/server/storefront-catalog";
import { getCategoryHero } from "@/content/category-heroes";
import { WHOLESALE_CATEGORY_SLUG } from "@/content/wholesale";

export function generateStaticParams() {
  return staticCategories.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/categories/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = await getStorefrontCategory(slug);
  if (!category) return {};
  return {
    title: category.name,
    description: category.description,
    alternates: { canonical: categoryHref(category.slug) },
    openGraph: {
      title: `${category.name} | S.G.S King Foods`,
      description: category.description,
      url: categoryHref(category.slug),
      images: [{ url: category.image.src, alt: category.image.alt }],
    },
  };
}

// No <Suspense> or loading.tsx around this page: the slugs come from
// generateStaticParams, so the whole page is prerendered into the initial HTML (a
// boundary made React stream the page after a skeleton, delaying LCP and shifting
// the footer). Slugs added later in the admin render on their first request and
// are then cached; unknown slugs still show the not-found page via notFound().
export default async function CategoryPage({ params }: PageProps<"/categories/[slug]">) {
  const { slug } = await params;
  // Wholesale & Distribution is an enquiry page, not a product listing.
  const isWholesale = slug === WHOLESALE_CATEGORY_SLUG;
  const [{ categories }, items] = await Promise.all([
    getStorefrontCatalogData(),
    isWholesale ? Promise.resolve([]) : getStorefrontItemsInCategory(slug),
  ]);
  const category = categories.find((c) => c.slug === slug);
  if (!category) notFound();

  const related = categories.filter((c) => c.slug !== category.slug);
  const categoryOptions = categories.map((c) => ({ slug: c.slug, name: c.name }));
  const photoHero = getCategoryHero(category.slug);

  return (
    <>
      {photoHero ? (
        <CategoryPhotoHero hero={photoHero} />
      ) : (
        <PageHero
          eyebrow={category.tagline}
          title={category.name}
          description={category.description}
          breadcrumbs={[
            { label: "Home", href: "/" },
            { label: "Shop", href: "/shop" },
            { label: category.name },
          ]}
        >
          <div className="relative mx-auto mt-6 aspect-[5/4] w-40 overflow-hidden rounded-full border-4 border-ivory shadow-card ring-1 ring-gold/50 sm:w-48">
            <Image
              src={category.image.src}
              alt={category.image.alt}
              fill
              unoptimized={category.image.src.endsWith(".svg")}
              sizes="192px"
              className="object-cover"
              preload
            />
          </div>
        </PageHero>
      )}

      {isWholesale ? (
        <section aria-labelledby="distributor-enquiry" className="heritage-paper">
          <div className="mx-auto w-full max-w-[960px] px-4 py-10 sm:px-8 sm:py-14 lg:px-10 lg:py-16">
            <SectionHeading id="distributor-enquiry" eyebrow="Partner with us" title="Become an SGS King Foods Distributor" />
            <p className="mx-auto mt-4 max-w-2xl text-pretty text-center font-sans text-[0.98rem] leading-relaxed text-ink/85 sm:text-[1.05rem]">
              Interested in partnering with SGS King Foods? Share your details and our team will connect with you to discuss
              wholesale pricing, distribution opportunities and partnership requirements.
            </p>
            <div className="mt-8 rounded-2xl border border-gold/35 bg-ivory p-5 shadow-soft sm:mt-10 sm:p-8 lg:p-10">
              <DistributorEnquiryForm />
            </div>
          </div>
        </section>
      ) : (
        <section aria-label={`${category.name} products`} className="heritage-paper">
          <div className="mx-auto w-full max-w-[1400px] px-4 py-8 sm:px-8 sm:py-10 lg:px-10 lg:py-12">
            <CatalogBrowser
              items={items}
              categories={categoryOptions}
              showCategoryFilter={false}
              showTypeFilter={false}
              searchPlaceholder={`Search ${category.name}…`}
              emptyMessage={items.length === 0 ? "Products in this category are coming soon." : "No products match your filters."}
            />
          </div>
        </section>
      )}

      {isWholesale && <ProductGallerySection />}

      <section aria-labelledby="related-categories" className="border-t border-gold/25 bg-cream/60 py-12 sm:py-16">
        <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-8 lg:px-10">
          <SectionHeading id="related-categories" eyebrow="Explore more" title="Related Categories" />
          <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-6">
            {related.map((c) => (
              <li key={c.slug}>
                <Link
                  href={categoryHref(c.slug)}
                  className="group flex h-full flex-col items-center gap-2 rounded-2xl border border-gold/30 bg-ivory p-3 text-center transition-[border-color,transform] duration-300 hover:-translate-y-0.5 hover:border-gold/70"
                >
                  <span className="relative aspect-square w-full max-w-24 overflow-hidden rounded-full border border-gold/40">
                    <Image
                      src={c.image.src}
                      alt=""
                      fill
                      unoptimized={c.image.src.endsWith(".svg")}
                      sizes="96px"
                      className="scale-125 object-cover object-[50%_60%]"
                    />
                  </span>
                  <span className="font-display text-[1rem] font-semibold leading-tight text-burgundy">{c.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
