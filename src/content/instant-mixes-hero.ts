/**
 * Copy and imagery for the Instant Food Mixes category hero
 * (/categories/instant-food-mixes). The category itself is managed in the
 * admin panel; this file only controls its dedicated hero.
 *
 * Images are the approved hero artwork with the baked-in lettering removed,
 * leaving the left side empty for live HTML text. Desktop is the full scene;
 * mobile is a crop of the food photography only (idlis on the banana leaf,
 * dosa, sambar, upma, pongal, podi, curry leaves, chillies and lentils),
 * shown below the stacked text.
 */
import type { CategoryHeroContent } from "@/content/category-heroes";

export const INSTANT_MIXES_CATEGORY_SLUG = "instant-food-mixes";

export const instantMixesHero: CategoryHeroContent = {
  eyebrow: "Rayalaseema Special",
  title: "Instant Food Mixes",
  description:
    "Convenient and tasty food mixes for traditional favorites, bringing homemade flavor to your table in just minutes.",
  // The idli plate starts under a third of the way across this wide scene,
  // so the copy sits higher in a narrower column to stay clear of it.
  desktopTextPlacement: "upper",
  desktopTextMaxWidth: "21vw",
  image: {
    alt: "Idlis on a banana leaf in a brass plate, a golden dosa, a steaming bowl of sambar, brass bowls of upma and pongal and a small bowl of chutney podi on burlap, with curry leaves, dried red chillies and lentils on a rustic wooden table",
    desktop: { src: "/images/instant/instant-hero-desktop.jpg", width: 2172, height: 724 },
    mobile: { src: "/images/instant/instant-hero-mobile.jpg", width: 1512, height: 724 },
    // When the wide scene is cropped to fill the hero, trim mostly from the
    // empty left so the pongal bowl on the right stays whole from 1280px up.
    desktopPosition: "85% center",
  },
};
