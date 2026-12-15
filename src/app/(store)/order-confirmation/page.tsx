import type { Metadata } from "next";

import { OnlineOrderConfirmation } from "@/components/commerce/OnlineOrderConfirmation";
import { PageHero } from "@/components/ui/PageHero";

export const metadata: Metadata = {
  title: "Order Confirmation",
  description: "Your S.G.S King Foods order confirmation.",
  robots: { index: false },
};

export default function OrderConfirmationPage() {
  return (
    <>
      <PageHero compact title="Order Confirmation" breadcrumbs={[{ label: "Home", href: "/" }, { label: "Order Confirmation" }]} />
      <section aria-label="Order confirmation" className="heritage-paper">
        <div className="mx-auto w-full max-w-[1280px] px-4 py-8 sm:px-8 sm:py-10 lg:px-10 lg:py-12">
          <OnlineOrderConfirmation />
        </div>
      </section>
    </>
  );
}
