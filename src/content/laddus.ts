/**
 * Copy and imagery for the Traditional Laddus category hero
 * (/categories/traditional-laddus). The category itself is managed in the
 * admin panel; this file only controls its dedicated hero.
 *
 * Images are the approved hero artwork with the baked-in lettering removed,
 * leaving the left side empty for live HTML text. Desktop is the full scene;
 * mobile is a crop of the food photography only (nuts, ghee bowl, ghee jar
 * and the full brass plate of laddus), shown below the stacked text.
 */
import type { CategoryHeroContent } from "@/content/category-heroes";

export const LADDUS_CATEGORY_SLUG = "traditional-laddus";

export const laddusHero: CategoryHeroContent = {
  eyebrow: "Rayalaseema Special",
  title: "Traditional Laddus",
  description:
    "Authentic, wholesome laddus made with traditional recipes, pure ingredients and the rich taste of Rayalaseema.",
  image: {
    alt: "Golden boondi laddus garnished with almond and pistachio slivers, stacked on a brass plate beside a brass bowl of ghee, a burlap-covered ghee jar and scattered almonds, cashews and pistachios on a rustic wooden table",
    desktop: { src: "/images/laddus/laddus-hero-desktop.jpg", width: 2172, height: 724 },
    mobile: { src: "/images/laddus/laddus-hero-mobile.jpg", width: 1492, height: 724 },
    // When the wide scene is cropped to fill the hero, trim the empty left
    // side first so the brass plate is never cut off on the right.
    desktopPosition: "right center",
  },
};
