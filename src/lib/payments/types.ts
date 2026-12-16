/**
 * Wire types for the online-payment API (/api/payments/razorpay/*), shared
 * by the route handlers and the browser. Contains no secrets.
 */

export type OnlinePaymentState = "paid" | "pending" | "failed";

/** Customer-facing summary of an online order (returned only to holders of both order ids). */
export type OnlineOrderView = {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  paymentState: OnlinePaymentState;
  createdAt: string;
  customerFirstName: string;
  /** Billing contact for the receipt. Optional: absent in records saved before receipts existed. */
  customer?: { name: string; phone: string; email?: string };
  items: { name: string; variant?: string; quantity: number; unitPrice?: number; mrp?: number; lineTotal: number }[];
  totals: { subtotal: number; discount?: number; delivery: number; total: number };
  shippingAddress: string;
  /** Set only once the payment is verified as paid. */
  paidAt?: string;
  /** Razorpay payment method (upi, card, netbanking, wallet, emi, paylater), once paid. */
  paymentMethod?: string;
};

export type CreateOnlineOrderResponse = {
  orderId: string;
  razorpayOrderId: string;
  /** Public Razorpay key id (safe to expose; never the secret). */
  keyId: string;
  amountPaise: number;
  currency: "INR";
  totals: { subtotal: number; delivery: number; total: number };
  /** True when the server total differs from what the browser showed. */
  priceChanged: boolean;
  prefill: { name: string; email?: string; contact: string };
};

export type ConfirmPaymentResponse = { state: OnlinePaymentState; order: OnlineOrderView; message?: string };

export type PaymentApiError = { error: string; code?: string; fieldErrors?: Record<string, string> };
