/**
 * Copy and imagery for the Roasted Nuts & Snacks category hero
 * (/categories/roasted-nuts-snacks). The category itself is managed in the
 * admin panel; this file only controls its dedicated hero.
 *
 * Images are the approved hero artwork with the baked-in lettering removed,
 * leaving the left side empty for live HTML text. Desktop is the full scene;
 * mobile is a crop of the food photography only (scattered nuts, leaves and
 * all five brass bowls on the burlap), shown below the stacked text.
 */
import type { CategoryHeroContent } from "@/content/category-heroes";

export const ROASTED_NUTS_CATEGORY_SLUG = "roasted-nuts-snacks";

export const roastedNutsHero: CategoryHeroContent = {
  eyebrow: "Rayalaseema Special",
  title: "Roasted Nuts & Snacks",
  description:
    "A wholesome selection of roasted nuts and savory snacks, perfectly crafted for a tasty, nutritious and anytime treat.",
  // The almond bowl and curry leaves start about a third of the way across
  // this wide scene, so the copy sits higher in a narrower column.
  desktopTextPlacement: "upper",
  desktopTextMaxWidth: "25vw",
  image: {
    alt: "Brass bowls of masala-roasted cashews, roasted almonds, pistachios, roasted chickpeas and a savoury snack mix on burlap, with curry leaves and scattered almonds, cashews and pistachios on a rustic wooden table",
    desktop: { src: "/images/nuts/nuts-hero-desktop.jpg", width: 2172, height: 724 },
    mobile: { src: "/images/nuts/nuts-hero-mobile.jpg", width: 1472, height: 724 },
    // When the wide scene is cropped to fill the hero, trim mostly from the
    // empty left so the chickpea bowl on the right stays whole from 1280px up.
    desktopPosition: "85% center",
  },
};
