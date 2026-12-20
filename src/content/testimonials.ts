/**
 * Storefront shape of a customer review. The reviews themselves are managed in
 * Admin → Reviews; only approved and visible ones reach the website (see
 * lib/storefront/reviews.ts). Nothing here is sample content.
 */
export type Testimonial = {
  id: string;
  customerName: string;
  /** Optional customer location, e.g. "Hyderabad". */
  location?: string;
  reviewText: string;
  /** Uploaded review screenshot / photo, or null when the review has none. */
  reviewImage: { src: string; alt: string } | null;
  /** 1–5 */
  rating: number;
  /** Linked to a real order (decided by the server when the review is saved). */
  verified: boolean;
};

export const testimonialsSection = {
  heading: "Loved by Thousands of Food Lovers",
} as const;
