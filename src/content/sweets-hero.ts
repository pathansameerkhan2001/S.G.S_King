/**
 * Copy and imagery for the Sweets & Chikkis category hero
 * (/categories/sweets-chikkis). The category itself is managed in the admin
 * panel; this file only controls its dedicated hero. (The homepage sweets
 * section's demo catalogue lives separately in content/sweets.ts.)
 *
 * Images are the approved hero artwork with the baked-in lettering removed,
 * leaving the left side empty for live HTML text. Desktop is the full scene;
 * mobile is a crop of the food photography only (leaves, square sweets, both
 * brass bowls and the full plate of chikkis), shown below the stacked text.
 */
import type { CategoryHeroContent } from "@/content/category-heroes";

export const SWEETS_CATEGORY_SLUG = "sweets-chikkis";

export const sweetsHero: CategoryHeroContent = {
  eyebrow: "Rayalaseema Special",
  title: "Sweets & Chikkis",
  description:
    "A delightful range of traditional sweets and crunchy chikkis made with natural ingredients and authentic Rayalaseema recipes.",
  // The sweets bowl starts about a third of the way across this wide scene, so
  // the copy sits higher in a narrower column to stay clear of it.
  desktopTextPlacement: "upper",
  desktopTextMaxWidth: "22vw",
  image: {
    alt: "Peanut, sesame and dry-fruit chikkis on a brass plate beside brass bowls of square milk sweets and golden laddus, with almond- and pistachio-topped sweets, curry leaves and scattered almonds, cashews and pistachios on a rustic wooden table",
    desktop: { src: "/images/sweets/sweets-hero-desktop.jpg", width: 2172, height: 724 },
    mobile: { src: "/images/sweets/sweets-hero-mobile.jpg", width: 1542, height: 724 },
    // When the wide scene is cropped to fill the hero, trim mostly from the
    // empty left so the brass plate of chikkis stays whole from 1280px up.
    desktopPosition: "85% center",
  },
};
