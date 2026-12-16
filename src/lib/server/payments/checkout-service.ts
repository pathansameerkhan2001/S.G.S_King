import "server-only";

import { randomBytes } from "node:crypto";

import type { Order, OrderTimelineEntry } from "@/lib/admin/schemas";
import type { CatalogItem } from "@/lib/catalog";
import type { ConfirmPaymentResponse, CreateOnlineOrderResponse, OnlineOrderView, OnlinePaymentState } from "@/lib/payments/types";

import { ConflictError } from "../repo/dynamo";
import type { OrdersStore } from "../repo/orders";
import { checkoutInput, confirmPaymentInput, statusQuery } from "./checkout-input";
import { priceCart, PricingError, type DeliveryRules } from "./pricing";
import { verifyPaymentSignature, verifyWebhookSignature, type RazorpayApi, type RazorpayPayment } from "./razorpay";

/**
 * Online checkout with Razorpay.
 *
 *  1. createOnlineOrder   – validate + price the cart on the server, create the
 *                           Razorpay order for that amount, store the order in
 *                           SGSKingOrders as status "pending" / payment "pending".
 *  2. confirmOnlinePayment – browser callback. Verifies the HMAC signature, then
 *                           re-checks the payment with the Razorpay API (status,
 *                           order id, amount) before marking it paid.
 *  3. handleRazorpayWebhook – signed server-to-server events; the reliable path
 *                           when the customer closes the browser after paying.
 *  4. getOnlinePaymentStatus – polling + reconciliation against the Razorpay API.
 *
 * Only (2) after API confirmation, (3), or (4) via the authenticated API can
 * set payment "paid". All transitions are idempotent and version-guarded.
 */

export type PaymentDeps = {
  razorpay: RazorpayApi;
  keySecret: string;
  webhookSecret?: string;
  orders: OrdersStore;
  loadCheckoutData(): Promise<{ catalog: CatalogItem[]; delivery: DeliveryRules }>;
  now?: () => Date;
  newOrderId?: () => string;
  /** Receives ids and outcomes only: never secrets, signatures or customer details. */
  log?: (level: "info" | "warn" | "error", message: string, meta?: Record<string, unknown>) => void;
};

export class PaymentServiceError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = "PaymentServiceError";
  }
}

const SYSTEM = "system";

const defaultLog: NonNullable<PaymentDeps["log"]> = (level, message, meta) => {
  const line = `[payments] ${message}${meta ? ` ${JSON.stringify(meta)}` : ""}`;
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
};

export function generateOrderId(date = new Date()) {
  const ymd = date.toISOString().slice(0, 10).replace(/-/g, "");
  return `SGS-${ymd}-${randomBytes(5).toString("hex").toUpperCase()}`;
}

const nowIso = (deps: PaymentDeps) => (deps.now?.() ?? new Date()).toISOString();
const log = (deps: PaymentDeps) => deps.log ?? defaultLog;

function zodFieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const key = i.path.map(String).join(".");
    if (!out[key]) out[key] = i.message;
  }
  return out;
}

export function paymentStateOf(order: Order): OnlinePaymentState {
  if (order.payment.status === "paid") return "paid";
  if (order.payment.status === "failed") return "failed";
  return "pending";
}

/**
 * Customer-facing order view (also the data behind the payment receipt).
 * Returned only to callers holding both the store and Razorpay order ids.
 */
export function toOrderView(order: Order): OnlineOrderView {
  const s = order.shipping;
  const paid = order.payment.status === "paid";
  return {
    orderId: order.orderId,
    razorpayOrderId: order.payment.razorpayOrderId ?? "",
    razorpayPaymentId: paid ? order.payment.razorpayPaymentId : undefined,
    paymentState: paymentStateOf(order),
    createdAt: order.createdAt,
    customerFirstName: order.customer.name.split(/\s+/)[0] ?? "",
    customer: { name: order.customer.name, phone: order.customer.phone, ...(order.customer.email ? { email: order.customer.email } : {}) },
    items: order.items.map((i) => ({ name: i.name, variant: i.variant, quantity: i.quantity, unitPrice: i.unitPrice, ...(i.mrp ? { mrp: i.mrp } : {}), lineTotal: i.lineTotal })),
    totals: { subtotal: order.totals.subtotal, discount: order.totals.discount, delivery: order.totals.delivery, total: order.totals.total },
    shippingAddress: [s.house, s.street, s.area, s.landmark && `Landmark: ${s.landmark}`, `${s.city}, ${s.state} - ${s.pincode}`].filter(Boolean).join(", "),
    ...(paid ? { paidAt: order.payment.paidAt, paymentMethod: order.payment.razorpayMethod } : {}),
  };
}

// ---------------------------------------------------------------- 1. create

export async function createOnlineOrder(raw: unknown, deps: PaymentDeps): Promise<CreateOnlineOrderResponse> {
  const parsed = checkoutInput.safeParse(raw);
  if (!parsed.success) {
    throw new PaymentServiceError(400, "Please check your details and try again.", "invalid_input", zodFieldErrors(parsed.error.issues));
  }
  const input = parsed.data;

  const { catalog, delivery } = await deps.loadCheckoutData();
  let priced;
  try {
    priced = priceCart(input.items, catalog, delivery);
  } catch (e) {
    if (e instanceof PricingError) throw new PaymentServiceError(409, e.message, e.code);
    throw e;
  }

  const orderId = (deps.newOrderId ?? generateOrderId)();
  const rzpOrder = await deps.razorpay.createOrder({
    amount: priced.amountPaise,
    currency: "INR",
    receipt: orderId,
    notes: { sgs_order_id: orderId },
  });
  if (!/^order_[A-Za-z0-9]{6,40}$/.test(rzpOrder.id) || rzpOrder.amount !== priced.amountPaise || rzpOrder.currency !== "INR") {
    log(deps)("error", "razorpay order mismatch", { orderId, razorpayOrderId: rzpOrder.id });
    throw new PaymentServiceError(502, "We couldn't start the payment. Please try again.", "gateway_mismatch");
  }

  const at = nowIso(deps);
  const { customer, shipping } = input;
  const order: Order = {
    orderId,
    createdAt: at,
    updatedAt: at,
    version: 1,
    status: "pending",
    payment: {
      method: "online",
      status: "pending",
      gateway: "razorpay",
      razorpayOrderId: rzpOrder.id,
      amountPaise: priced.amountPaise,
      currency: "INR",
    },
    customer: { name: customer.fullName, phone: customer.phone, ...(customer.email ? { email: customer.email } : {}) },
    shipping: {
      house: shipping.house,
      street: shipping.street,
      area: shipping.area,
      city: shipping.city,
      state: shipping.state,
      pincode: shipping.pincode,
      ...(shipping.landmark ? { landmark: shipping.landmark } : {}),
      addressType: shipping.addressType,
    },
    items: priced.items,
    totals: { subtotal: priced.subtotal, discount: 0, delivery: priced.delivery, total: priced.total },
    timeline: [{ at, status: "pending", payment: "pending", note: "Awaiting online payment (Razorpay).", by: SYSTEM }],
  };
  await deps.orders.create(order);
  log(deps)("info", "online order created", { orderId, razorpayOrderId: rzpOrder.id, amountPaise: priced.amountPaise });

  return {
    orderId,
    razorpayOrderId: rzpOrder.id,
    keyId: deps.razorpay.keyId,
    amountPaise: priced.amountPaise,
    currency: "INR",
    totals: { subtotal: priced.subtotal, delivery: priced.delivery, total: priced.total },
    priceChanged: input.expectedTotal !== undefined && Math.round(input.expectedTotal * 100) !== priced.amountPaise,
    prefill: { name: customer.fullName, contact: `+91${customer.phone}`, ...(customer.email ? { email: customer.email } : {}) },
  };
}

// ---------------------------------------------------------------- state transitions

/**
 * Read-modify-write with optimistic locking. `change` returns the next order,
 * or null when nothing should change (already in the target state).
 */
async function mutateOrder(orderId: string, change: (order: Order) => Order | null, deps: PaymentDeps): Promise<Order> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const current = await deps.orders.get(orderId);
    if (!current) throw new PaymentServiceError(404, "Order not found.", "not_found");
    const next = change(current);
    if (!next) return current;
    try {
      await deps.orders.replace({ ...next, updatedAt: nowIso(deps), version: current.version }, current.version);
      return { ...next, version: current.version + 1 };
    } catch (e) {
      if (e instanceof ConflictError) continue; // a concurrent callback/webhook won; re-read and re-decide
      throw e;
    }
  }
  throw new PaymentServiceError(503, "We're still confirming your payment. Please check again shortly.", "busy");
}

const withEntry = (order: Order, entry: Omit<OrderTimelineEntry, "by">): OrderTimelineEntry[] => [...(order.timeline ?? []), { ...entry, by: SYSTEM }];
const hasNote = (order: Order, note: string) => (order.timeline ?? []).some((t) => t.note === note);

/**
 * Applies a gateway-reported payment (fetched from the Razorpay API or
 * delivered by a signed webhook) to the stored order. Never trusts the browser.
 */
async function settlePayment(orderId: string, payment: RazorpayPayment, source: "checkout" | "webhook" | "reconcile", deps: PaymentDeps): Promise<Order> {
  return mutateOrder(
    orderId,
    (order) => {
      const p = order.payment;
      if (p.method !== "online" || !p.razorpayOrderId || payment.order_id !== p.razorpayOrderId) {
        log(deps)("warn", "payment does not belong to order", { orderId, razorpayPaymentId: payment.id, source });
        throw new PaymentServiceError(400, "This payment does not match the order.", "order_mismatch");
      }
      if (p.status === "paid" || p.status === "refunded") return null; // idempotent: never re-process

      const at = nowIso(deps);
      const amountOk = payment.amount === p.amountPaise && payment.currency === "INR";

      if ((payment.status === "captured" || payment.status === "authorized") && !amountOk) {
        const note = `Payment ${payment.id} amount/currency does not match the order. Manual review required; not marked paid.`;
        log(deps)("error", "payment amount mismatch", { orderId, razorpayPaymentId: payment.id, source });
        return hasNote(order, note) ? null : { ...order, timeline: withEntry(order, { at, note }) };
      }

      if (payment.status === "captured") {
        log(deps)("info", "payment verified", { orderId, razorpayPaymentId: payment.id, source });
        return {
          ...order,
          status: order.status === "pending" ? "confirmed" : order.status,
          payment: {
            ...p,
            status: "paid",
            razorpayPaymentId: payment.id,
            reference: payment.id,
            paidAt: at,
            ...(payment.method ? { razorpayMethod: payment.method.slice(0, 20) } : {}),
            failureReason: undefined,
          },
          timeline: withEntry(order, {
            at,
            ...(order.status === "pending" ? { status: "confirmed" as const } : {}),
            payment: "paid",
            note: `Payment ${payment.id} verified (${source === "webhook" ? "Razorpay webhook" : source === "reconcile" ? "Razorpay API reconciliation" : "checkout"}).`,
          }),
        };
      }

      if (payment.status === "authorized") {
        // Money is reserved but not captured yet (auto-capture off or in progress).
        if (p.razorpayPaymentId === payment.id && p.status === "pending") return null;
        return {
          ...order,
          payment: { ...p, status: "pending", razorpayPaymentId: payment.id, failureReason: undefined },
          timeline: withEntry(order, { at, payment: "pending", note: `Payment ${payment.id} authorized; awaiting capture.` }),
        };
      }

      if (payment.status === "failed") {
        if (p.status === "failed" && p.razorpayPaymentId === payment.id) return null;
        // A pending order only carries a payment id once a payment was authorized: don't regress it.
        if (p.status === "pending" && p.razorpayPaymentId && p.razorpayPaymentId !== payment.id) return null;
        const reason = [payment.error_code, payment.error_reason].filter(Boolean).join(" / ").slice(0, 120) || "failed";
        return {
          ...order,
          payment: { ...p, status: "failed", razorpayPaymentId: payment.id, failureReason: reason },
          timeline: withEntry(order, { at, payment: "failed", note: `Payment attempt ${payment.id} failed (${reason}). Customer may retry.` }),
        };
      }

      return null; // created / refunded at gateway: no change here
    },
    deps,
  );
}

async function loadOnlineOrder(orderId: string, razorpayOrderId: string, deps: PaymentDeps) {
  const order = await deps.orders.get(orderId);
  if (!order || order.payment.method !== "online" || order.payment.razorpayOrderId !== razorpayOrderId) {
    throw new PaymentServiceError(404, "Order not found.", "not_found");
  }
  return order;
}

// ---------------------------------------------------------------- 2. browser callback

export async function confirmOnlinePayment(raw: unknown, deps: PaymentDeps): Promise<ConfirmPaymentResponse> {
  const parsed = confirmPaymentInput.safeParse(raw);
  if (!parsed.success) throw new PaymentServiceError(400, "Invalid payment confirmation.", "invalid_input");
  const { orderId, razorpay_order_id: razorpayOrderId, razorpay_payment_id: razorpayPaymentId, razorpay_signature: signature } = parsed.data;

  if (!verifyPaymentSignature({ razorpayOrderId, razorpayPaymentId, signature }, deps.keySecret)) {
    log(deps)("warn", "invalid payment signature", { orderId });
    throw new PaymentServiceError(400, "We couldn't verify this payment. If money was deducted, it will be confirmed or refunded automatically.", "invalid_signature");
  }

  let order = await loadOnlineOrder(orderId, razorpayOrderId, deps);
  if (order.payment.status === "paid") return { state: "paid", order: toOrderView(order) }; // duplicate callback

  let payment: RazorpayPayment;
  try {
    payment = await deps.razorpay.fetchPayment(razorpayPaymentId);
  } catch (e) {
    log(deps)("warn", "payment fetch failed after valid signature", { orderId, error: (e as Error).name });
    return { state: "pending", order: toOrderView(order), message: "Payment received. We're confirming it with the bank." };
  }

  order = await settlePayment(orderId, payment, "checkout", deps);
  const state = paymentStateOf(order);
  return {
    state,
    order: toOrderView(order),
    ...(state === "pending" ? { message: "Payment received. We're confirming it with the bank." } : {}),
  };
}

// ---------------------------------------------------------------- 3. polling / reconciliation

export async function getOnlinePaymentStatus(raw: unknown, deps: PaymentDeps): Promise<ConfirmPaymentResponse> {
  const parsed = statusQuery.safeParse(raw);
  if (!parsed.success) throw new PaymentServiceError(400, "Invalid order reference.", "invalid_input");
  let order = await loadOnlineOrder(parsed.data.orderId, parsed.data.razorpayOrderId, deps);

  if (order.payment.status !== "paid") {
    try {
      const payments = await deps.razorpay.fetchOrderPayments(parsed.data.razorpayOrderId);
      const best = payments.find((p) => p.status === "captured") ?? payments.find((p) => p.status === "authorized");
      if (best) order = await settlePayment(order.orderId, best, "reconcile", deps);
    } catch (e) {
      if (e instanceof PaymentServiceError) throw e;
      log(deps)("warn", "reconciliation failed", { orderId: order.orderId, error: (e as Error).name });
    }
  }
  return { state: paymentStateOf(order), order: toOrderView(order) };
}

// ---------------------------------------------------------------- 4. webhook

type WebhookEvent = {
  event?: string;
  payload?: {
    payment?: { entity?: RazorpayPayment };
    order?: { entity?: { id?: string; receipt?: string; notes?: Record<string, string> | [] } };
  };
};

const noteOf = (notes: Record<string, string> | [] | undefined, key: string) =>
  notes && !Array.isArray(notes) && typeof notes[key] === "string" ? notes[key] : undefined;

const HANDLED_EVENTS = new Set(["payment.captured", "order.paid", "payment.authorized", "payment.failed"]);

export async function handleRazorpayWebhook(
  rawBody: string,
  signature: string | null,
  deps: PaymentDeps,
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!deps.webhookSecret) {
    log(deps)("error", "webhook received but RAZORPAY_WEBHOOK_SECRET is not set");
    return { status: 503, body: { error: "Webhook not configured" } };
  }
  if (!verifyWebhookSignature(rawBody, signature, deps.webhookSecret)) {
    log(deps)("warn", "invalid webhook signature");
    return { status: 400, body: { error: "Invalid signature" } };
  }

  let event: WebhookEvent;
  try {
    event = JSON.parse(rawBody) as WebhookEvent;
  } catch {
    return { status: 400, body: { error: "Invalid payload" } };
  }
  if (!event.event || !HANDLED_EVENTS.has(event.event)) return { status: 200, body: { ok: true, ignored: true } };

  const payment = event.payload?.payment?.entity;
  const rzpOrder = event.payload?.order?.entity;
  const orderId = rzpOrder?.receipt ?? noteOf(payment?.notes, "sgs_order_id") ?? noteOf(rzpOrder?.notes, "sgs_order_id");
  if (!payment?.id || !payment.order_id || !orderId || !/^SGS-[A-Z0-9-]{6,40}$/.test(orderId)) {
    log(deps)("warn", "webhook event without a matching store order", { event: event.event });
    return { status: 200, body: { ok: true, ignored: true } };
  }

  const order = await deps.orders.get(orderId);
  if (!order || order.payment.razorpayOrderId !== payment.order_id) {
    log(deps)("warn", "webhook for unknown order", { event: event.event, orderId });
    return { status: 200, body: { ok: true, ignored: true } };
  }

  try {
    await settlePayment(orderId, payment, "webhook", deps);
  } catch (e) {
    if (e instanceof PaymentServiceError && e.status < 500) return { status: 200, body: { ok: true, ignored: true } };
    throw e; // storage failure → 5xx so Razorpay retries
  }
  return { status: 200, body: { ok: true } };
}
