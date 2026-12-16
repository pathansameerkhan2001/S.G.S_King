import type { Order, PaymentStatus } from "./schemas";

/** Payment states in which the customer's money has been captured (possibly refunded since). */
export const SETTLED_PAYMENT_STATUSES: readonly PaymentStatus[] = ["paid", "refund_pending", "refunded"];
export const isSettledPayment = (status: PaymentStatus) => SETTLED_PAYMENT_STATUSES.includes(status);

/** Payment states that are still unpaid (an online "attempt" rather than an order). */
export const UNPAID_PAYMENT_STATUSES: readonly PaymentStatus[] = ["pending", "authorized", "failed", "cancelled"];

/**
 * Payment statuses an admin may set by hand. For Razorpay orders, "paid" and
 * "authorized" are never manual: they come only from Razorpay (verified
 * callback, signed webhook or the "Verify with Razorpay" reconciliation).
 * Manual changes cover what happens outside the website (refunds issued in
 * the Razorpay Dashboard, cancelling an unpaid order). Legacy non-gateway
 * orders keep full manual control.
 */
export function allowedManualPaymentStatuses(order: Pick<Order, "payment">): PaymentStatus[] {
  const { status, gateway, method } = order.payment;
  if (gateway !== "razorpay" && method !== "online") {
    return ["pending", "authorized", "paid", "failed", "refund_pending", "refunded", "cancelled"];
  }
  const next: Record<PaymentStatus, PaymentStatus[]> = {
    pending: ["cancelled"],
    authorized: [],
    paid: ["refund_pending", "refunded"],
    failed: ["cancelled"],
    refund_pending: ["refunded", "paid"],
    refunded: [],
    cancelled: ["pending"],
  };
  return [status, ...next[status]];
}

export function manualPaymentChangeError(order: Pick<Order, "payment">, target: PaymentStatus): string | null {
  if (allowedManualPaymentStatuses(order).includes(target)) return null;
  if (target === "paid" || target === "authorized") {
    return "Online payments can only be marked paid or authorized by Razorpay. Use “Verify with Razorpay” instead.";
  }
  return `Payment status can't change from “${order.payment.status}” to “${target}” manually.`;
}
