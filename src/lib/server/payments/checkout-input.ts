import "server-only";

import { z } from "zod";

import { indianStates } from "@/lib/order-validation";

/**
 * Untrusted checkout payload from the browser. Only identifiers and
 * quantities are accepted for items: names and prices are looked up on the
 * server. `expectedTotal` is used solely to tell the customer that the
 * amount changed; it never influences what is charged.
 */
const text = (max: number) => z.string().trim().max(max);

export const checkoutInput = z.object({
  customer: z.object({
    fullName: text(100).min(2, "Please enter your full name."),
    phone: z
      .string()
      .transform((v) => v.replace(/[\s-]/g, "").replace(/^(?:\+?91)(?=[6-9]\d{9}$)/, ""))
      .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number.")),
    email: z
      .string()
      .trim()
      .max(254)
      .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), "Enter a valid email address."),
  }),
  shipping: z.object({
    house: text(120).min(1, "Please enter your house / flat number."),
    street: text(160).min(1, "Please enter your street."),
    area: text(160).min(1, "Please enter your area / locality."),
    city: text(80).min(1, "Please enter your city."),
    state: z.enum(indianStates as [string, ...string[]], { message: "Please choose your state." }),
    pincode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit PIN code."),
    landmark: text(160).default(""),
    addressType: z.enum(["home", "work", "other"]).default("home"),
  }),
  items: z
    .array(
      z.object({
        itemKey: z.string().regex(/^(product|combo):[a-z0-9][a-z0-9-]{0,99}$/i, "Invalid item."),
        variantId: z.string().regex(/^[A-Za-z0-9_-]{1,60}$/, "Invalid item option."),
        quantity: z.number().int().min(1).max(1000),
      }),
    )
    .min(1, "Your cart is empty.")
    .max(50),
  expectedTotal: z.number().finite().nonnegative().optional(),
});

export type CheckoutInput = z.infer<typeof checkoutInput>;

export const confirmPaymentInput = z.object({
  orderId: z.string().regex(/^SGS-[A-Z0-9-]{6,40}$/, "Invalid order."),
  razorpay_order_id: z.string().regex(/^order_[A-Za-z0-9]{6,40}$/, "Invalid payment reference."),
  razorpay_payment_id: z.string().regex(/^pay_[A-Za-z0-9]{6,40}$/, "Invalid payment reference."),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/i, "Invalid payment signature."),
});

export type ConfirmPaymentInput = z.infer<typeof confirmPaymentInput>;

export const statusQuery = z.object({
  orderId: confirmPaymentInput.shape.orderId,
  razorpayOrderId: confirmPaymentInput.shape.razorpay_order_id,
});

/** Browser report after the Razorpay window closes without success (audit only; never sets a status). */
export const checkoutReportInput = z.object({
  orderId: confirmPaymentInput.shape.orderId,
  razorpayOrderId: confirmPaymentInput.shape.razorpay_order_id,
  outcome: z.enum(["dismissed", "failed"]),
  razorpayPaymentId: confirmPaymentInput.shape.razorpay_payment_id.optional(),
});
