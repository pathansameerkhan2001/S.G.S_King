/**
 * Copy and imagery for the Tea & Chai Blends category hero
 * (/categories/tea-chai-blends). The category itself is managed in the admin
 * panel; this file only controls its dedicated hero. (The homepage Masalas &
 * Spices / Tea & Chai section is separate and unaffected.)
 *
 * Images are the approved hero artwork with the baked-in lettering removed,
 * leaving the left side empty for live HTML text. Desktop is the full scene;
 * mobile is a crop of the tea photography only (spice and tea-leaf bowls,
 * ginger, the two glasses of chai, the glass teapot and the whole spices),
 * shown below the stacked text.
 */
import type { CategoryHeroContent } from "@/content/category-heroes";

export const TEA_CATEGORY_SLUG = "tea-chai-blends";

export const teaHero: CategoryHeroContent = {
  eyebrow: "Rayalaseema Special",
  title: "Tea & Chai Blends",
  description:
    "Aromatic and refreshing tea and chai blends, crafted with premium leaves and natural spices for a rich and authentic experience.",
  // The chai-spice bowl starts under a third of the way across this wide
  // scene, so the copy sits higher in a narrower column to stay clear (the
  // heading wraps to three short lines).
  desktopTextPlacement: "upper",
  desktopTextMaxWidth: "19vw",
  image: {
    alt: "Two glasses of steaming masala chai on a wooden tray beside a glass teapot of brewed tea, with brass bowls of loose black tea and whole chai spices, fresh ginger, green cardamom, cinnamon sticks, star anise, cloves and tea leaves on burlap and a rustic wooden table",
    desktop: { src: "/images/tea/tea-hero-desktop.jpg", width: 2172, height: 724 },
    mobile: { src: "/images/tea/tea-hero-mobile.jpg", width: 1552, height: 724 },
    // When the wide scene is cropped to fill the hero, trim only from the
    // empty left so the teapot handle on the far right stays whole from 1280px up.
    desktopPosition: "right center",
  },
};
