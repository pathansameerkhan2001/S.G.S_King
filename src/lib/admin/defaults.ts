import { commerce } from "@/content/commerce";
import { business, businessHours } from "@/content/contact";
import type { StoreSettings } from "@/lib/admin/schemas";
import { DEFAULT_ANNOUNCEMENT_BAR_CONFIG } from "@/lib/storefront/cms";

/** Default store settings derived from built-in website content (used before settings.json is first saved). */
export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: business.name,
  email: business.email,
  phones: [...business.phones],
  whatsapp: business.whatsapp,
  whatsappGreeting: "Hello S.G.S King Foods, I would like to know more about your products.",
  addressLines: [...business.addressLines],
  businessHours: [...businessHours],
  deliveryFee: commerce.deliveryFee ?? undefined,
  freeDeliveryAbove: commerce.freeDeliveryAbove ?? undefined,
  codEnabled: false,
  announcement: DEFAULT_ANNOUNCEMENT_BAR_CONFIG.items.map((i) => i.label),
  announcementBar: DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
  suppressedStaticSlugs: [],
  suppressedStaticCategorySlugs: [],
  suppressedStaticComboSlugs: [],
};
