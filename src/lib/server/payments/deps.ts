import "server-only";

import { commerce } from "@/content/commerce";
import { getRazorpayConfig } from "@/lib/server/env";
import { listCategories, listCombos, listProducts } from "@/lib/server/repo/catalog";
import { readDoc } from "@/lib/server/repo/documents";
import { dynamoOrdersStore } from "@/lib/server/repo/orders";
import { mergeCatalogForStorefront } from "@/lib/storefront/catalog-merge";

import type { PaymentDeps } from "./checkout-service";
import { createRazorpayApi } from "./razorpay";

/**
 * Trusted pricing data, read fresh (uncached) for every payment. Unlike the
 * storefront reader, AWS errors are NOT swallowed with a static fallback:
 * if live prices can't be read, no payment is started.
 */
async function loadCheckoutData() {
  const [dynamoProducts, dynamoCategories, dynamoCombos, settingsDoc] = await Promise.all([
    listProducts(),
    listCategories(),
    listCombos(),
    readDoc("settings"),
  ]);
  const settings = settingsDoc.data;
  const { items } = mergeCatalogForStorefront({
    dynamoProducts,
    dynamoCategories,
    dynamoCombos,
    suppressedStaticSlugs: settings?.suppressedStaticSlugs ?? [],
    suppressedStaticCategorySlugs: settings?.suppressedStaticCategorySlugs ?? [],
    suppressedStaticComboSlugs: settings?.suppressedStaticComboSlugs ?? [],
  });
  return {
    catalog: items,
    delivery: {
      deliveryFee: settings?.deliveryFee ?? commerce.deliveryFee,
      freeDeliveryAbove: settings?.freeDeliveryAbove ?? commerce.freeDeliveryAbove,
    },
  };
}

export function getPaymentDeps(): PaymentDeps {
  const cfg = getRazorpayConfig();
  return {
    razorpay: createRazorpayApi(cfg),
    keySecret: cfg.keySecret,
    webhookSecret: cfg.webhookSecret,
    orders: dynamoOrdersStore,
    loadCheckoutData,
  };
}
