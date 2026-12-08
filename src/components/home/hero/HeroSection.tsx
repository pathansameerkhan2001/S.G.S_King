import { getStorefrontHeroSlider } from "@/lib/server/storefront-config";
import { resolveStorefrontHeroSlides } from "@/lib/storefront/cms";

import { HeroSlider } from "./HeroSlider";

export async function HeroSection() {
  const sliderConfig = await getStorefrontHeroSlider();
  const slides = resolveStorefrontHeroSlides(sliderConfig);
  if (slides.length === 0) return null;

  return (
    <HeroSlider
      slides={slides}
      autoplaySeconds={sliderConfig.autoplaySeconds}
      transitionStyle={sliderConfig.transitionStyle}
    />
  );
}
