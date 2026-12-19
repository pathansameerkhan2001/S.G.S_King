/**
 * Categories that replace the standard PageHero with a full-bleed
 * photographic hero (see components/catalog/CategoryPhotoHero.tsx).
 * Each entry is keyed by the category slug managed in the admin panel.
 */
import { HONEY_CATEGORY_SLUG, honeyHero } from "@/content/honey";
import { INSTANT_MIXES_CATEGORY_SLUG, instantMixesHero } from "@/content/instant-mixes-hero";
import { LADDUS_CATEGORY_SLUG, laddusHero } from "@/content/laddus";
import { MASALAS_CATEGORY_SLUG, masalasHero } from "@/content/masalas-hero";
import { MILLET_CATEGORY_SLUG, milletHero } from "@/content/millet-hero";
import { ROASTED_NUTS_CATEGORY_SLUG, roastedNutsHero } from "@/content/roasted-nuts-hero";
import { SWEETS_CATEGORY_SLUG, sweetsHero } from "@/content/sweets-hero";
import { TEA_CATEGORY_SLUG, teaHero } from "@/content/tea-hero";
import { WHOLESALE_CATEGORY_SLUG, wholesaleHero } from "@/content/wholesale";

type HeroImageFile = { readonly src: string; readonly width: number; readonly height: number };

export type CategoryHeroContent = {
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  /**
   * Where the text block sits on the full desktop scene (xl and up).
   * "center" (default) centres it vertically; "upper" lifts it towards the
   * top for scenes whose products reach into the lower-left corner.
   */
  readonly desktopTextPlacement?: "center" | "upper";
  /** Width cap for the text block on the desktop scene. Defaults to 29vw. */
  readonly desktopTextMaxWidth?: string;
  readonly image: {
    readonly alt: string;
    /** Full scene, shown behind the text from the xl breakpoint up. */
    readonly desktop: HeroImageFile;
    /** Product-only crop, shown uncropped below the stacked text. */
    readonly mobile: HeroImageFile;
    /** CSS object-position for the desktop scene. Defaults to centre. */
    readonly desktopPosition?: string;
  };
};

const categoryHeroes: Readonly<Record<string, CategoryHeroContent>> = {
  [WHOLESALE_CATEGORY_SLUG]: wholesaleHero,
  [LADDUS_CATEGORY_SLUG]: laddusHero,
  [HONEY_CATEGORY_SLUG]: honeyHero,
  [SWEETS_CATEGORY_SLUG]: sweetsHero,
  [ROASTED_NUTS_CATEGORY_SLUG]: roastedNutsHero,
  [MILLET_CATEGORY_SLUG]: milletHero,
  [INSTANT_MIXES_CATEGORY_SLUG]: instantMixesHero,
  [MASALAS_CATEGORY_SLUG]: masalasHero,
  [TEA_CATEGORY_SLUG]: teaHero,
};

export function getCategoryHero(slug: string): CategoryHeroContent | undefined {
  return Object.hasOwn(categoryHeroes, slug) ? categoryHeroes[slug] : undefined;
}
