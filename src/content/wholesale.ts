/**
 * Copy and imagery for the Wholesale & Distribution category hero
 * (/categories/wholesale-distribution). The category itself is managed in
 * the admin panel; this file only controls its dedicated hero.
 *
 * Images are the approved hero artwork with the left side left empty for
 * live HTML text. Desktop is the full scene; mobile is a crop of the
 * product photography only, shown below the stacked text.
 */
export const WHOLESALE_CATEGORY_SLUG = "wholesale-distribution";

export const wholesaleHero = {
  eyebrow: "Rayalaseema Special",
  title: "Wholesale & Distribution",
  description:
    "Partner with SGS King Foods for premium, authentic food products in bulk for retail, institutional and distribution needs.",
  image: {
    alt: "Glass jar of mixed nuts in golden honey with honey pouring from a wooden dipper, beside a burlap-covered honey jar, honeycomb, almonds, cashews, walnuts and a bowl of mixed nuts on a rustic wooden table",
    desktop: { src: "/images/wholesale/wholesale-hero-desktop.jpg", width: 2172, height: 724 },
    mobile: { src: "/images/wholesale/wholesale-hero-mobile.jpg", width: 1382, height: 724 },
  },
} as const;
