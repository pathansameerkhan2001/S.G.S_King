import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ItemDetailView } from "@/components/catalog/ItemDetailView";
import { ItemJsonLd } from "@/components/catalog/ItemJsonLd";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { catalogProducts, categoryHref } from "@/lib/catalog";
import {
  getStorefrontCategory,
  getStorefrontProduct,
  getStorefrontRelatedItems,
} from "@/lib/server/storefront-catalog";

export function generateStaticParams() {
  return catalogProducts.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const item = await getStorefrontProduct(slug);
  if (!item) return {};
  const description = item.description ?? `${item.name} from S.G.S King Foods, Kadapa, Rayalaseema.`;
  return {
    title: item.name,
    description,
    alternates: { canonical: item.href },
    openGraph: {
      title: `${item.name} | S.G.S King Foods`,
      description,
      url: item.href,
      images: item.images.map((i) => ({ url: i.src, alt: i.alt })),
    },
  };
}

// No <Suspense> or loading.tsx around this page: the slugs come from
// generateStaticParams, so the whole page is prerendered into the initial HTML (a
// boundary made React stream the page after a skeleton, delaying LCP and shifting
// the footer). Slugs added later in the admin render on their first request and
// are then cached; unknown slugs still show the not-found page via notFound().
export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const item = await getStorefrontProduct(slug);
  if (!item) notFound();

  const [category, related] = await Promise.all([
    item.categorySlug ? getStorefrontCategory(item.categorySlug) : Promise.resolve(undefined),
    getStorefrontRelatedItems(item, 4),
  ]);

  return (
    <div className="heritage-paper">
      <ItemJsonLd item={item} />
      <div className="mx-auto w-full max-w-[1280px] px-4 pb-16 pt-6 sm:px-8 lg:px-10 lg:pb-24">
        <Breadcrumbs
          className="mb-6"
          items={[
            { label: "Home", href: "/" },
            { label: "Shop", href: "/shop" },
            ...(item.categorySlug && category ? [{ label: category.name, href: categoryHref(item.categorySlug) }] : []),
            { label: item.name },
          ]}
        />
        <ItemDetailView itemKey={item.key} item={item} related={related} categoryTitle={category?.name} />
      </div>
    </div>
  );
}
