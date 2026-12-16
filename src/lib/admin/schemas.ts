import { z } from "zod";

/**
 * Validation schemas and types for admin-managed data.
 * Server actions validate ALL input against these before writing.
 * (Pure module: also imported for types by client form components.)
 */

const slug = z
  .string()
  .trim()
  .min(2, "At least 2 characters")
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lowercase letters, numbers and hyphens only");
const rupees = z.coerce.number().int("Whole rupees only").min(0).max(1_000_000);
const requiredRupees = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : v),
  z.coerce.number({ error: "Selling price is required" }).int("Whole rupees only").min(0, "Price must be ₹0 or more").max(1_000_000),
);
const optionalRupees = z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : v), rupees.optional());
const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) => z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : v), text(max).optional());
/** Built-in static image path preserved when importing existing storefront products. */
export const staticImagePath = z
  .string()
  .trim()
  .regex(/^\/images\/[a-zA-Z0-9/_.-]+\.(?:svg|jpg|jpeg|png|webp|avif|gif)$/, "Invalid built-in image path");
export const optionalStaticImagePath = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : v),
  staticImagePath.optional(),
);
export const skuSchema = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : v),
  z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,40}$/, "SKU: 2–40 letters, numbers, hyphens or underscores")
    .optional(),
);
export const sweetCategoryValues = ["chikkis", "laddus", "traditional-sweets", "jaggery-treats"] as const;
/** S3 object key inside the media/ prefix (images + videos). */
const MEDIA_FOLDER_PATTERN = "(?:products|combos|categories|homepage|reviews)";
export const imageMediaKey = z
  .string()
  .regex(new RegExp(`^media/${MEDIA_FOLDER_PATTERN}/\\d{4}/\\d{2}/[a-zA-Z0-9-]+\\.(jpg|jpeg|png|webp|avif|gif)$`), "Invalid image media reference");
export const videoMediaKey = z
  .string()
  .regex(new RegExp(`^media/${MEDIA_FOLDER_PATTERN}/\\d{4}/\\d{2}/[a-zA-Z0-9-]+\\.(mp4|webm)$`), "Invalid video media reference");
export const mediaKey = z
  .string()
  .regex(new RegExp(`^media/${MEDIA_FOLDER_PATTERN}/\\d{4}/\\d{2}/[a-zA-Z0-9-]+\\.(jpg|jpeg|png|webp|avif|gif|mp4|webm)$`), "Invalid media reference");

const hexColor = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex color (e.g. #650a16)");
const isSafeHref = (value: string) => {
  if (/^\/(?!\/)[a-zA-Z0-9\-._~:/?#[\]@!$&'()*+,;=%]*$/.test(value)) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
};
const safeHref = z.string().trim().max(240).refine(isSafeHref, "Must be a site path starting with / or an https:// URL");
const optionalSafeHref = z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : v), safeHref.optional());

export const availability = z.enum(["in_stock", "low_stock", "out_of_stock"]);

// ---------------------------------------------------------------- categories
export const categoryInput = z.object({
  categoryId: slug,
  name: text(80).min(2, "Name is required"),
  description: text(1000).default(""),
  imageKey: imageMediaKey.optional(),
  fallbackImageUrl: optionalStaticImagePath,
  displayOrder: z.coerce.number().int().min(0).max(9999).default(0),
  visible: z.boolean().default(true),
});
export type CategoryInput = z.infer<typeof categoryInput>;
export type Category = CategoryInput & { createdAt: string; updatedAt: string; version: number };

// ---------------------------------------------------------------- products
export const variantInput = z
  .object({
    id: z.string().trim().regex(/^[a-z0-9-]{1,30}$/, "Variant id: lowercase letters, numbers, hyphens"),
    label: text(40).min(1, "Size label is required"),
    price: requiredRupees,
    mrp: optionalRupees,
    stock: z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : v), z.coerce.number().int().min(0).max(100000).optional()),
  })
  .refine((v) => v.mrp === undefined || v.mrp >= v.price, { message: "Original price must be ≥ selling price", path: ["mrp"] });

export const nutritionRowInput = z.object({
  label: text(60).min(1, "Nutrition label is required"),
  value: text(60).min(1, "Nutrition value is required"),
});

export const productInput = z.object({
  name: text(120).min(2, "Name is required"),
  slug,
  sku: skuSchema,
  shortDescription: optionalText(280),
  description: text(4000).default(""),
  categoryId: slug,
  variants: z.array(variantInput).min(1, "Add at least one size").max(12),
  images: z.array(imageMediaKey).max(12).default([]),
  fallbackImageUrl: optionalStaticImagePath,
  badge: optionalText(40),
  ingredients: optionalText(2000),
  storage: optionalText(1000),
  tags: z.array(text(40).min(1)).max(15).default([]),
  sweetCategories: z.array(z.enum(sweetCategoryValues)).max(4).default([]),
  nutrition: z.array(nutritionRowInput).max(12).default([]),
  availability: availability.default("in_stock"),
  isBestseller: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
  visible: z.boolean().default(true),
  displayOrder: z.coerce.number().int().min(0).max(9999).default(100),
});
export type ProductInput = z.infer<typeof productInput>;
export type Product = ProductInput & { productId: string; createdAt: string; updatedAt: string; version: number };

// ---------------------------------------------------------------- combos
export const comboIncludedItemInput = z.object({
  name: text(80).min(1, "Item name is required"),
  quantity: optionalText(40),
});

export const comboInput = z
  .object({
    name: text(120).min(2, "Name is required"),
    slug,
    description: text(4000).default(""),
    items: z
      .array(z.object({ productId: z.string().regex(/^prd_[a-z0-9]+$/), quantity: z.coerce.number().int().min(1).max(50) }))
      .default([]),
    includedItems: z.array(comboIncludedItemInput).max(20).default([]),
    price: requiredRupees,
    mrp: optionalRupees,
    packSize: optionalText(40),
    badge: optionalText(40),
    images: z.array(imageMediaKey).max(12).default([]),
    fallbackImageUrl: optionalStaticImagePath,
    availability: availability.default("in_stock"),
    isFeatured: z.boolean().default(false),
    visible: z.boolean().default(true),
    displayOrder: z.coerce.number().int().min(0).max(9999).default(100),
  })
  .refine((v) => v.mrp === undefined || v.mrp >= v.price, { message: "Original price must be ≥ combo price", path: ["mrp"] })
  .superRefine((v, ctx) => {
    if (v.items.length === 0 && v.includedItems.length === 0) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "Add at least one product or included item" });
    }
  });
export type ComboInput = z.infer<typeof comboInput>;
export type Combo = ComboInput & { comboId: string; createdAt: string; updatedAt: string; version: number };

// ---------------------------------------------------------------- orders
export const orderStatuses = ["pending", "confirmed", "packed", "shipped", "delivered", "cancelled"] as const;
/**
 * Payment lifecycle (independent of the order/fulfilment status):
 * pending → authorized → paid (captured) → refund_pending → refunded; failed / cancelled when unpaid.
 */
export const paymentStatuses = ["pending", "authorized", "paid", "failed", "refund_pending", "refunded", "cancelled"] as const;
export const paymentStatusLabels: Record<(typeof paymentStatuses)[number], string> = {
  pending: "Pending",
  authorized: "Authorized",
  paid: "Paid / Captured",
  failed: "Failed",
  refund_pending: "Refund Pending",
  refunded: "Refunded",
  cancelled: "Cancelled",
};
export type OrderStatus = (typeof orderStatuses)[number];
export type PaymentStatus = (typeof paymentStatuses)[number];

export type OrderItem = {
  productId?: string;
  comboId?: string;
  /** Storefront catalogue key (`product:slug` / `combo:slug`) and variant id, for online orders. */
  itemKey?: string;
  variantId?: string;
  sku?: string;
  name: string;
  variant?: string;
  quantity: number;
  unitPrice: number;
  /** Catalogue MRP per unit, when higher than unitPrice (for the "you saved" line). */
  mrp?: number;
  lineTotal: number;
};
/** Audit-trail event types. Entries without a type are legacy notes (written before typed events). */
export const orderEventTypes = [
  "order_created",
  "payment_initiated",
  "payment_authorized",
  "payment_captured",
  "payment_failed",
  "payment_verified",
  "verification_failed",
  "checkout_dismissed",
  "webhook_processed",
  "refund_initiated",
  "refund_completed",
  "refund_failed",
  "amount_mismatch",
  "order_status_updated",
  "admin_action",
] as const;
export type OrderEventType = (typeof orderEventTypes)[number];
export type OrderEventSource = "checkout" | "webhook" | "reconcile" | "admin" | "system" | "customer";
/**
 * One append-only audit entry. Never edited or removed after it is written.
 * `eventId` holds the Razorpay webhook event id (x-razorpay-event-id) for idempotency.
 */
export type OrderTimelineEntry = {
  at: string;
  status?: OrderStatus;
  payment?: PaymentStatus;
  note?: string;
  by?: string;
  type?: OrderEventType;
  source?: OrderEventSource;
  /** Related reference: Razorpay order / payment / refund id. */
  ref?: string;
  /** Gateway failure code / reason, where provided. */
  reason?: string;
  eventId?: string;
};
/** One Razorpay payment attempt on an order (a retry creates a new attempt). No card/UPI details. */
export type PaymentAttempt = {
  paymentId: string;
  status: "created" | "authorized" | "captured" | "failed" | "refunded";
  method?: string;
  amountPaise: number;
  errorCode?: string;
  errorReason?: string;
  firstSeenAt: string;
  updatedAt: string;
};
export type PaymentRefund = { refundId: string; amountPaise: number; status: "pending" | "processed" | "failed"; updatedAt: string };
/** Online-payment gateway details (set only by the server, never from browser input). */
export type OrderGatewayPayment = {
  gateway?: "razorpay";
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  /** Amount the gateway order was created for, in paise. */
  amountPaise?: number;
  currency?: "INR";
  paidAt?: string;
  /** Razorpay-reported payment method of the captured payment (upi, card, netbanking, wallet, ...). */
  razorpayMethod?: string;
  /** Last gateway-reported failure, for support (no card/UPI details). */
  failureReason?: string;
  /** Every Razorpay payment attempt seen for this order, oldest first. */
  attempts?: PaymentAttempt[];
  /** Total refunded so far, in paise (from Razorpay). */
  refundedPaise?: number;
  refunds?: PaymentRefund[];
};
export type Order = {
  orderId: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  status: OrderStatus;
  payment: { method: "cod" | "online"; status: PaymentStatus; reference?: string } & OrderGatewayPayment;
  customer: { name: string; phone: string; email?: string };
  shipping: { house: string; street: string; area: string; city: string; state: string; pincode: string; landmark?: string; addressType?: string };
  items: OrderItem[];
  totals: { subtotal: number; discount: number; delivery: number; total: number };
  couponCode?: string;
  notes?: string;
  timeline: OrderTimelineEntry[];
};

export const orderUpdateInput = z.object({
  status: z.enum(orderStatuses),
  paymentStatus: z.enum(paymentStatuses),
  paymentReference: optionalText(120),
  note: optionalText(500),
});

// ---------------------------------------------------------------- announcement bar / hero / settings / homepage
export const announcementItemInput = z.object({
  id: z.string().trim().regex(/^[a-zA-Z0-9_-]{1,40}$/, "Invalid item id"),
  label: text(120).min(1, "Announcement text is required"),
  icon: z.enum(["none", "truck", "location"]).default("none"),
  highlight: z.boolean().default(false),
});

export const announcementBarInput = z.object({
  enabled: z.boolean().default(true),
  items: z.array(announcementItemInput).max(8).default([]),
  displayMode: z.enum(["auto", "static", "scrolling"]).default("auto"),
  scrollDurationSeconds: z.coerce.number().int().min(12).max(60).default(32),
  bgColor: hexColor.default("#650a16"),
  textColor: hexColor.default("#fff9f0"),
});
export type AnnouncementBarItem = z.infer<typeof announcementItemInput>;
export type AnnouncementBarConfig = z.infer<typeof announcementBarInput>;

export const heroFocalPoints = ["default", "center", "top", "bottom", "left", "right"] as const;
export const heroOverlayStrengths = ["none", "subtle", "medium", "strong"] as const;

export const heroInput = z
  .object({
    enabled: z.boolean().default(true),
    eyebrow: text(80).default(""),
    headingLine1: text(100).min(1, "Hero title is required"),
    headingLine2: text(100).default(""),
    description: text(500).default(""),
    primaryCtaLabel: text(50).min(1, "Primary CTA label is required"),
    primaryCtaHref: safeHref,
    secondaryCtaLabel: optionalText(50),
    secondaryCtaHref: optionalSafeHref,
    desktopMediaType: z.enum(["image", "video"]).default("image"),
    desktopImageKey: z.preprocess((v) => (v === "" ? undefined : v), imageMediaKey.optional()),
    desktopImageAlt: optionalText(220),
    desktopVideoKey: z.preprocess((v) => (v === "" ? undefined : v), videoMediaKey.optional()),
    desktopPosterKey: z.preprocess((v) => (v === "" ? undefined : v), imageMediaKey.optional()),
    mobileMode: z.enum(["fallback", "custom"]).default("fallback"),
    mobileMediaType: z.enum(["image", "video"]).default("image"),
    mobileImageKey: z.preprocess((v) => (v === "" ? undefined : v), imageMediaKey.optional()),
    mobileImageAlt: optionalText(220),
    mobileVideoKey: z.preprocess((v) => (v === "" ? undefined : v), videoMediaKey.optional()),
    mobilePosterKey: z.preprocess((v) => (v === "" ? undefined : v), imageMediaKey.optional()),
    focalPoint: z.enum(heroFocalPoints).default("default"),
    contentAlignment: z.enum(["left", "center"]).default("left"),
    textPlacement: z.enum(["media-right", "media-left"]).default("media-right"),
    overlayStrength: z.enum(heroOverlayStrengths).default("subtle"),
  })
  .superRefine((h, ctx) => {
    if (h.desktopMediaType === "video" && !h.desktopVideoKey) {
      ctx.addIssue({ code: "custom", path: ["desktopVideoKey"], message: "Upload or select a desktop video" });
    }
    if (h.mobileMode === "custom" && h.mobileMediaType === "video" && !h.mobileVideoKey) {
      ctx.addIssue({ code: "custom", path: ["mobileVideoKey"], message: "Upload or select a mobile video" });
    }
    if (h.secondaryCtaLabel && !h.secondaryCtaHref) {
      ctx.addIssue({ code: "custom", path: ["secondaryCtaHref"], message: "Enter a destination for the secondary CTA" });
    }
    if (h.secondaryCtaHref && !h.secondaryCtaLabel) {
      ctx.addIssue({ code: "custom", path: ["secondaryCtaLabel"], message: "Enter a label for the secondary CTA" });
    }
  });
export type HeroConfig = z.infer<typeof heroInput>;

export const heroSlideInput = z
  .object({
    id: z.string().trim().regex(/^[a-zA-Z0-9_-]{1,40}$/, "Invalid slide id"),
    desktopImageKey: z.preprocess((v) => (v === "" || v === null ? undefined : v), imageMediaKey.optional()),
    mobileImageKey: z.preprocess((v) => (v === "" || v === null ? undefined : v), imageMediaKey.optional()),
    enabled: z.boolean().default(true),
    published: z.boolean().default(false),
    displayOrder: z.coerce.number().int().min(0).max(999).default(0),
  })
  .superRefine((s, ctx) => {
    if (!s.desktopImageKey && !s.mobileImageKey) {
      ctx.addIssue({
        code: "custom",
        path: ["desktopImageKey"],
        message: "Upload or select at least a desktop or mobile slide image",
      });
    }
  });
export type HeroSlide = z.infer<typeof heroSlideInput>;

const emptyToUndefined = (v: unknown) => (v === "" || v === null ? undefined : v);

/** Direct https link to an .mp4 / .webm file (no page links such as YouTube, no credentials in the URL). */
export const heroVideoUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => {
    try {
      const u = new URL(v);
      return u.protocol === "https:" && !u.username && !u.password && /\.(mp4|webm)$/i.test(u.pathname);
    } catch {
      return false;
    }
  }, "Enter a direct https:// link to an .mp4 or .webm file (YouTube/Vimeo page links are not supported)");

/**
 * Optional homepage hero video. When enabled and playable it replaces the image
 * slider; the slider (or the built-in hero photo) remains the fallback and the
 * poster image is shown until the video plays or if it fails to load.
 */
export const heroVideoInput = z
  .object({
    enabled: z.boolean().default(false),
    source: z.enum(["upload", "url"]).default("upload"),
    desktopVideoKey: z.preprocess(emptyToUndefined, videoMediaKey.optional()),
    mobileVideoKey: z.preprocess(emptyToUndefined, videoMediaKey.optional()),
    desktopVideoUrl: z.preprocess(emptyToUndefined, heroVideoUrl.optional()),
    mobileVideoUrl: z.preprocess(emptyToUndefined, heroVideoUrl.optional()),
    posterKey: z.preprocess(emptyToUndefined, imageMediaKey.optional()),
    mobilePosterKey: z.preprocess(emptyToUndefined, imageMediaKey.optional()),
    heading: text(120).default(""),
    subtitle: text(300).default(""),
    ctaLabel: optionalText(50),
    ctaHref: optionalSafeHref,
  })
  .superRefine((v, ctx) => {
    if (v.enabled && v.source === "upload" && !v.desktopVideoKey) {
      ctx.addIssue({ code: "custom", path: ["desktopVideoKey"], message: "Upload or select the hero video" });
    }
    if (v.enabled && v.source === "url" && !v.desktopVideoUrl) {
      ctx.addIssue({ code: "custom", path: ["desktopVideoUrl"], message: "Enter the hero video URL" });
    }
    if (v.ctaLabel && !v.ctaHref) ctx.addIssue({ code: "custom", path: ["ctaHref"], message: "Enter a link for the button" });
    if (v.ctaHref && !v.ctaLabel) ctx.addIssue({ code: "custom", path: ["ctaLabel"], message: "Enter the button text" });
  });
export type HeroVideoConfig = z.infer<typeof heroVideoInput>;

export const heroSliderInput = z.object({
  enabled: z.boolean().default(true),
  autoplaySeconds: z.coerce.number().int().min(3).max(15).default(5),
  transitionStyle: z.enum(["fade", "slide"]).default("fade"),
  slides: z.array(heroSlideInput).max(12).default([]),
  video: heroVideoInput.optional(),
});
export type HeroSliderConfig = z.infer<typeof heroSliderInput>;

/** Legacy hero shape supported cleanly when migrating older homepage.json documents. */
export const legacyHeroInput = z.object({
  eyebrow: text(80).default(""),
  heading: text(160).min(1),
  subheading: text(500).default(""),
  ctaLabel: text(50).min(1),
  ctaHref: safeHref,
  imageKey: z.preprocess((v) => (v === "" ? undefined : v), imageMediaKey.optional()),
});
export type LegacyHeroConfig = z.infer<typeof legacyHeroInput>;

export const settingsInput = z.object({
  storeName: text(80).min(2),
  email: z.email().max(120),
  phones: z.array(z.string().regex(/^[6-9]\d{9}$/, "10-digit Indian mobile")).min(1).max(4),
  whatsapp: z.string().regex(/^[6-9]\d{9}$/, "10-digit Indian mobile"),
  whatsappGreeting: text(300).default(""),
  addressLines: z.array(text(160)).min(1).max(5),
  businessHours: z.array(z.object({ days: text(60).min(1), hours: text(60).min(1) })).max(7).default([]),
  deliveryFee: optionalRupees,
  freeDeliveryAbove: optionalRupees,
  codEnabled: z.boolean().default(false),
  announcement: z.array(text(120)).max(8).default([]),
  announcementBar: announcementBarInput.optional(),
  suppressedStaticSlugs: z.array(slug).max(100).default([]),
  suppressedStaticCategorySlugs: z.array(slug).max(100).default([]),
  suppressedStaticComboSlugs: z.array(slug).max(100).default([]),
});
export type StoreSettings = z.infer<typeof settingsInput>;

export const promoSection = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  title: text(120).min(1),
  text: text(600).default(""),
  ctaLabel: optionalText(40),
  ctaHref: z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(/^\/[a-zA-Z0-9\-/?=&#]*$/, "Must be a site path starting with /").max(200).optional()),
  imageKey: imageMediaKey.optional(),
  visible: z.boolean().default(true),
  order: z.coerce.number().int().min(0).max(999).default(0),
});
export const homepageInput = z.object({
  hero: z.union([heroInput, legacyHeroInput]).optional(),
  heroSlider: heroSliderInput.optional(),
  featuredProductIds: z.array(z.string().regex(/^prd_[a-z0-9]+$/)).max(24).default([]),
  collectionOrder: z.array(slug).max(30).default([]),
  promoSections: z.array(promoSection).max(12).default([]),
});
export type HomepageConfig = z.infer<typeof homepageInput>;

export const reviewInput = z.object({
  id: z.string().regex(/^rev_[a-z0-9]+$/),
  customerName: text(80).min(1),
  location: optionalText(80),
  text: text(2000).min(5),
  rating: z.coerce.number().int().min(1).max(5),
  imageKey: imageMediaKey.optional(),
  /** Set only by the server, and only when orderId refers to an existing order. */
  orderId: optionalText(60),
  approved: z.boolean().default(false),
  visible: z.boolean().default(false),
  displayOrder: z.coerce.number().int().min(0).max(9999).default(100),
});
export type Review = z.infer<typeof reviewInput> & { verifiedPurchase: boolean; createdAt: string; updatedAt: string };

export const couponInput = z
  .object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, "3–20 letters/numbers"),
    type: z.enum(["percent", "fixed"]),
    value: z.coerce.number().int().min(1).max(100000),
    minOrder: optionalRupees,
    maxUses: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().int().min(1).max(1_000_000).optional()),
    perCustomerLimit: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().int().min(1).max(100).optional()),
    startsAt: optionalText(30),
    endsAt: optionalText(30),
    active: z.boolean().default(true),
  })
  .refine((c) => c.type !== "percent" || c.value <= 90, { message: "Percentage discounts are capped at 90%", path: ["value"] })
  .refine((c) => !c.startsAt || !c.endsAt || c.startsAt <= c.endsAt, { message: "End date must be after start date", path: ["endsAt"] });
export type Coupon = z.infer<typeof couponInput> & { usedCount: number; createdAt: string; updatedAt: string };

/** Formats zod errors as { field: message } for forms. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
