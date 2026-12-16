import { getStorefrontHeroSlider } from "@/lib/server/storefront-config";
import { resolveStorefrontHeroSlides, resolveStorefrontHeroVideo } from "@/lib/storefront/cms";

import { HeroSlider } from "./HeroSlider";
import { HeroVideo } from "./HeroVideo";

export async function HeroSection() {
  const sliderConfig = await getStorefrontHeroSlider();
  // An enabled hero video replaces the slider; the slider (or built-in photo) is the fallback.
  const video = resolveStorefrontHeroVideo(sliderConfig);
  if (video) return <HeroVideo video={video} />;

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
