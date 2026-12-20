/**
 * Product photos for the Wholesale & Distribution gallery, in display order
 * (the first one starts in the centre). These are the original photographs,
 * turned upright, with only the plain sack background around the bag trimmed
 * to a common 3:4 frame. Packaging and labels are untouched.
 */
export const GALLERY_IMAGE = { width: 780, height: 1040 } as const;

const photo = (file: string, contents: string) => ({
  src: `/images/wholesale/gallery/${file}.webp`,
  alt: `Clear bag of S.G.S King Dry Fruits & Whole Spices pouches: ${contents}`,
});

export const wholesaleGallery = {
  eyebrow: "Our Products",
  title: "Our Products & Distribution Range",
  description:
    "Explore our authentic SGS King Foods product range, crafted with care to bring traditional flavours to every customer.",
  photos: [
    photo("cashews", "cashews"),
    photo("cardamom", "green cardamom"),
    photo("raisins", "raisins"),
    photo("cloves", "cloves"),
    photo("melon-seeds", "melon seeds"),
    photo("fennel-seeds", "fennel seeds"),
    photo("poppy-seeds", "poppy seeds"),
    photo("black-pepper", "black pepper"),
    photo("white-granules", "fine white granules"),
    photo("cinnamon", "cinnamon pieces"),
    photo("almonds", "almonds"),
    photo("cumin-seeds", "cumin seeds"),
    photo("tempering-mix", "tempering mix of mustard seeds, cumin and lentils"),
    photo("fenugreek-seeds", "fenugreek seeds"),
  ],
} as const;
