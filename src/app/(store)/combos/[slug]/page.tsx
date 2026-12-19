import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ItemDetailView } from "@/components/catalog/ItemDetailView";
import { ItemJsonLd } from "@/components/catalog/ItemJsonLd";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { catalogCombos } from "@/lib/catalog";
import {
  getStorefrontCombo,
  getStorefrontProductsInCombo,
  getStorefrontRelatedItems,
} from "@/lib/server/storefront-catalog";

export function generateStaticParams() {
  return catalogCombos.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/combos/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const item = await getStorefrontCombo(slug);
  if (!item) return {};
  const description = item.description ?? `${item.name} combo pack from S.G.S King Foods.`;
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
export default async function ComboPage({ params }: PageProps<"/combos/[slug]">) {
  const { slug } = await params;
  const item = await getStorefrontCombo(slug);
  if (!item) notFound();

  const [related, includedProducts] = await Promise.all([
    getStorefrontRelatedItems(item, 4),
    getStorefrontProductsInCombo(item),
  ]);

  return (
    <div className="heritage-paper">
      <ItemJsonLd item={item} />
      <div className="mx-auto w-full max-w-[1280px] px-4 pb-16 pt-6 sm:px-8 lg:px-10 lg:pb-24">
        <Breadcrumbs
          className="mb-6"
          items={[
            { label: "Home", href: "/" },
            { label: "Combo Products", href: "/shop?type=combo" },
            { label: item.name },
          ]}
        />
        <ItemDetailView itemKey={item.key} item={item} related={related} includedProducts={includedProducts.slice(0, 4)} />
      </div>
    </div>
  );
}
