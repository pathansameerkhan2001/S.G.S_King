import { getStorefrontAnnouncementBar } from "@/lib/server/storefront-config";

import { AnnouncementBarView } from "./AnnouncementBarView";

/**
 * Slim promotional bar configured from the Admin Panel (falls back to default
 * brand highlights if no admin configuration exists).
 */
export async function AnnouncementBar() {
  const config = await getStorefrontAnnouncementBar();
  return <AnnouncementBarView config={config} />;
}
