import { getStorefrontReviews } from "@/lib/server/storefront-config";

import { TestimonialsView } from "./TestimonialsView";

/** Customer reviews published from Admin → Reviews. Hidden while none are published. */
export async function TestimonialsSection() {
  return <TestimonialsView testimonials={await getStorefrontReviews()} />;
}
