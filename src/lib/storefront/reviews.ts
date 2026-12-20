import type { Testimonial } from "@/content/testimonials";
import type { Review } from "@/lib/admin/schemas";

import { storefrontMediaUrl } from "./cms";

/**
 * Admin reviews → homepage cards. Only approved AND visible reviews pass, in
 * display order (newest first when equal). Internal fields such as the linked
 * order ID are left out because this data is sent to the browser.
 */
export function publishedTestimonials(reviews: readonly Review[]): Testimonial[] {
  return reviews
    .filter((r) => r.approved && r.visible)
    .sort((a, b) => a.displayOrder - b.displayOrder || b.createdAt.localeCompare(a.createdAt))
    .map((r) => {
      const src = storefrontMediaUrl(r.imageKey);
      return {
        id: r.id,
        customerName: r.customerName,
        location: r.location,
        reviewText: r.text,
        reviewImage: src ? { src, alt: `Photo or message shared by ${r.customerName} with their review` } : null,
        rating: r.rating,
        verified: r.verifiedPurchase,
      };
    });
}
