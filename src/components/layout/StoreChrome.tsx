import type { ReactNode } from "react";

import { getStorefrontCatalogData } from "@/lib/server/storefront-catalog";

import { AnnouncementBar } from "./AnnouncementBar";
import { FloatingSocialBar } from "./FloatingSocialBar";
import { FloatingSocialGate } from "./FloatingSocialGate";
import { Footer } from "./footer/Footer";
import { Header } from "./Header";

/** Storefront chrome: announcement bar, header, main, footer and floating social bar. */
export async function StoreChrome({ children }: { children: ReactNode }) {
  const { categories } = await getStorefrontCatalogData();

  return (
    <>
      <AnnouncementBar />
      <Header categories={categories} />
      <main id="main">{children}</main>
      <Footer categories={categories} />
      <FloatingSocialGate>
        <FloatingSocialBar />
      </FloatingSocialGate>
    </>
  );
}
