/**
 * Copy and imagery for the Millet & Nutrition Powders category hero
 * (/categories/millet-nutrition-powders). The category itself is managed in
 * the admin panel; this file only controls its dedicated hero. (The homepage
 * millet showcase section is separate and unaffected.)
 *
 * Images are the approved hero artwork with the baked-in lettering removed,
 * leaving the left side empty for live HTML text. Desktop is the full scene;
 * mobile is a crop of the food photography only (grain sack, earthen pot, all
 * the brass bowls of powders and grains, the millet drink and the millet
 * stalk), shown below the stacked text.
 */
import type { CategoryHeroContent } from "@/content/category-heroes";

export const MILLET_CATEGORY_SLUG = "millet-nutrition-powders";

export const milletHero: CategoryHeroContent = {
  eyebrow: "Rayalaseema Special",
  title: "Millet & Nutrition Powders",
  description:
    "Wholesome millet-based powders and nutrition blends, rich in natural goodness for better energy, immunity and overall well-being.",
  // The curry leaves and millet bowl start about a third of the way across
  // this wide scene and the heading needs three lines, so the copy sits
  // higher in a narrower column to stay clear of them.
  desktopTextPlacement: "upper",
  desktopTextMaxWidth: "23vw",
  image: {
    alt: "Brass bowls of ragi, foxtail millet, multigrain and green nutrition powders on burlap, beside a sack of whole grains, an earthen pot, a glass of millet drink, a millet stalk, almonds, pumpkin seeds and curry leaves on a rustic wooden table",
    desktop: { src: "/images/millet/millet-hero-desktop.jpg", width: 2172, height: 724 },
    mobile: { src: "/images/millet/millet-hero-mobile.jpg", width: 1492, height: 724 },
    // When the wide scene is cropped to fill the hero, trim mostly from the
    // empty left so the millet stalk and drink on the right stay whole from
    // 1280px up.
    desktopPosition: "85% center",
  },
};
