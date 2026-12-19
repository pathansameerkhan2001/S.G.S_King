/**
 * Copy and imagery for the Masalas & Spices category hero
 * (/categories/masalas-spices). The category itself is managed in the admin
 * panel; this file only controls its dedicated hero. (The homepage Masalas &
 * Spices / Tea & Chai section is separate and unaffected.)
 *
 * Images are the approved hero artwork with the baked-in lettering removed,
 * leaving the left side empty for live HTML text. Desktop is the full scene;
 * mobile is a crop of the spice photography only (ginger, chillies, mortar
 * and pestle, all the brass spice bowls and the whole spices), shown below
 * the stacked text.
 */
import type { CategoryHeroContent } from "@/content/category-heroes";

export const MASALAS_CATEGORY_SLUG = "masalas-spices";

export const masalasHero: CategoryHeroContent = {
  eyebrow: "Rayalaseema Special",
  title: "Masalas & Spices",
  description:
    "Aromatic and authentic spice blends and masalas, crafted with handpicked ingredients to add rich flavor and true Rayalaseema taste to your dishes.",
  // The ginger and basil leaves start under a third of the way across this
  // wide scene, so the copy sits higher in a narrower column to stay clear.
  desktopTextPlacement: "upper",
  desktopTextMaxWidth: "21vw",
  image: {
    alt: "Brass bowls of red chilli, turmeric, coriander and cumin powders, a stone mortar and pestle, black peppercorns, cinnamon sticks, star anise, cloves, cardamom, bay leaves, dried red chillies, ginger, garlic and an onion on burlap and a rustic wooden table",
    desktop: { src: "/images/masalas/masalas-hero-desktop.jpg", width: 2172, height: 724 },
    mobile: { src: "/images/masalas/masalas-hero-mobile.jpg", width: 1512, height: 724 },
    // When the wide scene is cropped to fill the hero, trim mostly from the
    // empty left so the peppercorn bowl on the right stays whole from 1280px up.
    desktopPosition: "85% center",
  },
};
