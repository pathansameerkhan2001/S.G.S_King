import "server-only";

import { commerce } from "@/content/commerce";
import type { OrderItem } from "@/lib/admin/schemas";
import type { CatalogItem } from "@/lib/catalog";

/**
 * Server-side cart pricing for online payment. Every price comes from the
 * trusted catalogue passed in; the browser only supplies item keys,
 * variant ids and quantities. Money is summed in integer paise.
 */

export type CartLineInput = { itemKey: string; variantId: string; quantity: number };
export type DeliveryRules = { deliveryFee?: number | null; freeDeliveryAbove?: number | null };

export type PricedCart = {
  items: OrderItem[];
  subtotal: number;
  delivery: number;
  total: number;
  /** Amount to charge, in paise (what the Razorpay order is created for). */
  amountPaise: number;
};

export type PricingErrorCode = "empty" | "too_many_lines" | "unknown_item" | "unknown_variant" | "unavailable" | "not_sellable_online" | "quantity" | "stock" | "invalid_price" | "amount";

export class PricingError extends Error {
  constructor(
    public code: PricingErrorCode,
    message: string,
    public itemKey?: string,
  ) {
    super(message);
    this.name = "PricingError";
  }
}

export const MAX_CART_LINES = 50;
/** Razorpay's minimum order amount is ₹1 (100 paise). */
export const MIN_AMOUNT_PAISE = 100;
/** Safety ceiling for a single online order (₹5,00,000). */
export const MAX_AMOUNT_PAISE = 5_00_000_00;

const toPaise = (rupees: number) => Math.round(rupees * 100);
const toRupees = (paise: number) => paise / 100;
const validMoney = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

export function priceCart(
  lines: CartLineInput[],
  catalog: CatalogItem[],
  rules: DeliveryRules,
  opts: { maxQuantity?: number; allowDemoItems?: boolean } = {},
): PricedCart {
  const maxQuantity = opts.maxQuantity ?? commerce.maxQuantity;
  if (lines.length === 0) throw new PricingError("empty", "Your cart is empty.");
  if (lines.length > MAX_CART_LINES) throw new PricingError("too_many_lines", "Your cart has too many different items.");

  // Merge duplicate lines so the per-line quantity limit can't be bypassed.
  const merged = new Map<string, CartLineInput>();
  for (const l of lines) {
    if (!Number.isInteger(l.quantity) || l.quantity < 1) throw new PricingError("quantity", "Invalid quantity.", l.itemKey);
    const key = `${l.itemKey}|${l.variantId}`;
    const prev = merged.get(key);
    merged.set(key, prev ? { ...prev, quantity: prev.quantity + l.quantity } : { ...l });
  }

  const byKey = new Map(catalog.map((i) => [i.key, i]));
  const items: OrderItem[] = [];
  let subtotalPaise = 0;

  for (const line of merged.values()) {
    const item = byKey.get(line.itemKey);
    if (!item) throw new PricingError("unknown_item", "An item in your cart is no longer available. Please review your cart.", line.itemKey);
    if (item.isDemo && !opts.allowDemoItems) {
      throw new PricingError("not_sellable_online", `${item.name} can't be ordered online yet. Please remove it from your cart to continue.`, line.itemKey);
    }
    if (item.availability === "out_of_stock") throw new PricingError("unavailable", `${item.name} is out of stock.`, line.itemKey);
    const variant = item.variants.find((v) => v.id === line.variantId);
    if (!variant) throw new PricingError("unknown_variant", `The selected pack of ${item.name} is no longer available. Please review your cart.`, line.itemKey);
    if (line.quantity > maxQuantity) throw new PricingError("quantity", `You can order at most ${maxQuantity} of ${item.name}.`, line.itemKey);
    if (typeof variant.stock === "number" && variant.stock < line.quantity) {
      throw new PricingError("stock", variant.stock > 0 ? `Only ${variant.stock} of ${item.name} (${variant.label}) left in stock.` : `${item.name} (${variant.label}) is out of stock.`, line.itemKey);
    }
    if (!validMoney(variant.price) || variant.price <= 0) throw new PricingError("invalid_price", `${item.name} can't be ordered online right now.`, line.itemKey);

    const unitPaise = toPaise(variant.price);
    const linePaise = unitPaise * line.quantity;
    subtotalPaise += linePaise;
    items.push({
      ...(item.kind === "product" ? { productId: item.slug } : { comboId: item.slug }),
      itemKey: item.key,
      variantId: variant.id,
      sku: item.sku,
      name: item.name,
      variant: variant.label,
      quantity: line.quantity,
      unitPrice: toRupees(unitPaise),
      ...(validMoney(variant.mrp) && toPaise(variant.mrp) > unitPaise ? { mrp: toRupees(toPaise(variant.mrp)) } : {}),
      lineTotal: toRupees(linePaise),
    });
  }

  // Delivery mirrors the cart summary rule (src/lib/cart/store.ts → summarise).
  const fee = validMoney(rules.deliveryFee) ? rules.deliveryFee : 0;
  const freeAbove = validMoney(rules.freeDeliveryAbove) ? rules.freeDeliveryAbove : null;
  const deliveryPaise = freeAbove !== null && subtotalPaise >= toPaise(freeAbove) ? 0 : toPaise(fee);
  const amountPaise = subtotalPaise + deliveryPaise;

  if (!Number.isSafeInteger(amountPaise) || amountPaise < MIN_AMOUNT_PAISE || amountPaise > MAX_AMOUNT_PAISE) {
    throw new PricingError("amount", "This order amount can't be paid online. Please contact us to place it.");
  }

  return { items, subtotal: toRupees(subtotalPaise), delivery: toRupees(deliveryPaise), total: toRupees(amountPaise), amountPaise };
}
