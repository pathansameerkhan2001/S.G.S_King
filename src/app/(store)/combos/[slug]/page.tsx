import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ItemDetailView } from "@/components/catalog/ItemDetailView";
import { ItemJsonLd } from "@/components/catalog/ItemJsonLd";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { CardGridSkeleton } from "@/components/ui/Skeletons";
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

async function ComboContent({ params }: { params: Promise<{ slug: string }> }) {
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

export default function ComboPage({ params }: PageProps<"/combos/[slug]">) {
  return (
    <Suspense
      fallback={
        <div className="heritage-paper">
          <div className="mx-auto w-full max-w-[1280px] px-4 pb-16 pt-10 sm:px-8 lg:px-10">
            <CardGridSkeleton count={4} />
          </div>
        </div>
      }
    >
      <ComboContent params={params} />
    </Suspense>
  );
}
