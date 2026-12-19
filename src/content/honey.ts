/**
 * Copy and imagery for the Honey & Honey Blends category hero
 * (/categories/honey-blends). The category itself is managed in the admin
 * panel; this file only controls its dedicated hero.
 *
 * Images are the approved hero artwork with the baked-in lettering removed,
 * leaving the left side empty for live HTML text. Desktop is the full scene;
 * mobile is a crop of the honey photography only (blossom, honeycomb, all
 * three jars and the nuts), shown below the stacked text.
 */
import type { CategoryHeroContent } from "@/content/category-heroes";

export const HONEY_CATEGORY_SLUG = "honey-blends";

export const honeyHero: CategoryHeroContent = {
  eyebrow: "Rayalaseema Special",
  title: "Honey & Honey Blends",
  description:
    "Pure, natural honey and flavorful honey blends crafted for everyday wellness, energy and a healthier lifestyle.",
  // The blossom and honeycomb reach further left than in the other scenes, so
  // the copy sits higher (as in the approved artwork) in a slightly narrower
  // column to stay clear of them.
  desktopTextPlacement: "upper",
  desktopTextMaxWidth: "27vw",
  image: {
    alt: "Honey dripping from a wooden dipper into a glass jar of golden honey, beside a burlap-covered honey jar, honeycomb, a jar of honey blended with nuts and dried fruit, a white blossom, rose petals, almonds, cashews and pistachios on a rustic wooden table",
    desktop: { src: "/images/honey/honey-hero-desktop.jpg", width: 2172, height: 724 },
    mobile: { src: "/images/honey/honey-hero-mobile.jpg", width: 1572, height: 724 },
    // When the wide scene is cropped to fill the hero, trim mostly from the
    // empty left so the nut-blend jar stays whole at 1280px and up, while the
    // honeycomb stays clear of the text.
    desktopPosition: "75% center",
  },
};
