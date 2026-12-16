import "server-only";

import { randomBytes } from "node:crypto";

import { isSettledPayment } from "@/lib/admin/payment-rules";
import type { Order, OrderTimelineEntry } from "@/lib/admin/schemas";
import type { CatalogItem } from "@/lib/catalog";
import type { ConfirmPaymentResponse, CreateOnlineOrderResponse, OnlineOrderView, OnlinePaymentState } from "@/lib/payments/types";

import { ConflictError } from "../repo/dynamo";
import type { OrdersStore } from "../repo/orders";
import { checkoutInput, checkoutReportInput, confirmPaymentInput, statusQuery } from "./checkout-input";
import { applyGatewayPayment, applyRefundEvent, hasEventId, SYSTEM, type GatewayContext } from "./ledger";
import { priceCart, PricingError, type DeliveryRules } from "./pricing";
import { verifyPaymentSignature, verifyWebhookSignature, type RazorpayApi, type RazorpayPayment, type RazorpayRefund } from "./razorpay";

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
 * set payment "paid". All transitions are idempotent and version-guarded, and
 * every change is appended to the order's audit timeline (see ./ledger.ts).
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

/** Customer-facing state. Refunds happen later and don't invalidate the payment receipt. */
export function paymentStateOf(order: Order): OnlinePaymentState {
  if (isSettledPayment(order.payment.status)) return "paid";
  if (order.payment.status === "failed" || order.payment.status === "cancelled") return "failed";
  return "pending"; // pending / authorized
}

/**
 * Customer-facing order view (also the data behind the payment receipt).
 * Returned only to callers holding both the store and Razorpay order ids.
 */
export function toOrderView(order: Order): OnlineOrderView {
  const s = order.shipping;
  const paid = isSettledPayment(order.payment.status);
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
    timeline: [
      { at, status: "pending", payment: "pending", type: "order_created", source: "system", note: "Order created at checkout; awaiting online payment.", by: SYSTEM },
      {
        at,
        type: "payment_initiated",
        source: "system",
        ref: rzpOrder.id,
        note: `Razorpay order ${rzpOrder.id} created for ₹${(priced.amountPaise / 100).toLocaleString("en-IN")}.`,
        by: SYSTEM,
      },
    ],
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

/** Applies authenticated gateway data through the ledger (idempotent, version-guarded). */
async function settlePayment(orderId: string, payment: RazorpayPayment, ctx: Omit<GatewayContext, "at">, deps: PaymentDeps): Promise<Order> {
  return mutateOrder(
    orderId,
    (order) => {
      const p = order.payment;
      if (p.method !== "online" || !p.razorpayOrderId || payment.order_id !== p.razorpayOrderId) {
        log(deps)("warn", "payment does not belong to order", { orderId, razorpayPaymentId: payment.id, source: ctx.source });
        throw new PaymentServiceError(400, "This payment does not match the order.", "order_mismatch");
      }
      const next = applyGatewayPayment(order, payment, { ...ctx, at: nowIso(deps) });
      if (next && next.payment.status !== p.status) {
        log(deps)("info", `payment ${next.payment.status}`, { orderId, razorpayPaymentId: payment.id, source: ctx.source });
      }
      if (next?.timeline.some((t, i) => i >= (order.timeline ?? []).length && t.type === "amount_mismatch")) {
        log(deps)("error", "payment amount mismatch", { orderId, razorpayPaymentId: payment.id, source: ctx.source });
      }
      return next;
    },
    deps,
  );
}

/** Reconciles every payment Razorpay has for the order (oldest first), recording each attempt. */
async function reconcileFromGateway(order: Order, deps: PaymentDeps): Promise<Order> {
  const payments = await deps.razorpay.fetchOrderPayments(order.payment.razorpayOrderId!);
  let current = order;
  for (const payment of [...payments].sort((a, b) => (a.created_at ?? 0) - (b.created_at ?? 0))) {
    current = await settlePayment(order.orderId, payment, { source: "reconcile" }, deps);
  }
  return current;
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
    await recordVerificationFailure(orderId, razorpayOrderId, razorpayPaymentId, deps);
    throw new PaymentServiceError(400, "We couldn't verify this payment. If money was deducted, it will be confirmed or refunded automatically.", "invalid_signature");
  }

  let order = await loadOnlineOrder(orderId, razorpayOrderId, deps);
  if (isSettledPayment(order.payment.status)) return { state: "paid", order: toOrderView(order) }; // duplicate callback

  let payment: RazorpayPayment;
  try {
    payment = await deps.razorpay.fetchPayment(razorpayPaymentId);
  } catch (e) {
    log(deps)("warn", "payment fetch failed after valid signature", { orderId, error: (e as Error).name });
    return { state: "pending", order: toOrderView(order), message: "Payment received. We're confirming it with the bank." };
  }

  order = await settlePayment(orderId, payment, { source: "checkout" }, deps);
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

  if (!isSettledPayment(order.payment.status)) {
    try {
      order = await reconcileFromGateway(order, deps);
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
    refund?: { entity?: RazorpayRefund };
  };
};

const noteOf = (notes: Record<string, string> | [] | undefined, key: string) =>
  notes && !Array.isArray(notes) && typeof notes[key] === "string" ? notes[key] : undefined;

const PAYMENT_EVENTS = new Set(["payment.captured", "order.paid", "payment.authorized", "payment.failed"]);
const REFUND_EVENTS = new Set(["refund.created", "refund.processed", "refund.failed"]);
const ORDER_ID_RE = /^SGS-[A-Z0-9-]{6,40}$/;
const EVENT_ID_RE = /^[A-Za-z0-9_-]{6,80}$/;

export async function handleRazorpayWebhook(
  rawBody: string,
  signature: string | null,
  deps: PaymentDeps,
  eventIdHeader?: string | null,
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
  const name = event.event;
  if (!name || (!PAYMENT_EVENTS.has(name) && !REFUND_EVENTS.has(name))) return { status: 200, body: { ok: true, ignored: true } };
  const eventId = eventIdHeader && EVENT_ID_RE.test(eventIdHeader) ? eventIdHeader : undefined;

  const payment = event.payload?.payment?.entity;
  const refund = event.payload?.refund?.entity;
  const rzpOrder = event.payload?.order?.entity;
  const razorpayOrderId = payment?.order_id ?? rzpOrder?.id;

  let orderId = rzpOrder?.receipt ?? noteOf(payment?.notes, "sgs_order_id") ?? noteOf(rzpOrder?.notes, "sgs_order_id");
  if (!orderId && razorpayOrderId && deps.razorpay.fetchOrder) {
    // Refund events carry no order entity: ask Razorpay which store order this is (receipt = our order id).
    try {
      orderId = (await deps.razorpay.fetchOrder(razorpayOrderId)).receipt;
    } catch (e) {
      log(deps)("warn", "webhook order lookup failed", { event: name, error: (e as Error).name });
      return { status: 503, body: { error: "Order lookup failed" } }; // let Razorpay retry
    }
  }
  if (!razorpayOrderId || !orderId || !ORDER_ID_RE.test(orderId) || (PAYMENT_EVENTS.has(name) && !payment?.id) || (REFUND_EVENTS.has(name) && !refund?.id)) {
    log(deps)("warn", "webhook event without a matching store order", { event: name });
    return { status: 200, body: { ok: true, ignored: true } };
  }

  const order = await deps.orders.get(orderId);
  if (!order || order.payment.razorpayOrderId !== razorpayOrderId) {
    log(deps)("warn", "webhook for unknown order", { event: name, orderId });
    return { status: 200, body: { ok: true, ignored: true } };
  }
  if (eventId && hasEventId(order, eventId)) {
    log(deps)("info", "duplicate webhook delivery ignored", { event: name, orderId });
    return { status: 200, body: { ok: true, duplicate: true } };
  }

  try {
    if (REFUND_EVENTS.has(name)) {
      await mutateOrder(orderId, (o) => applyRefundEvent(o, refund!, payment, { source: "webhook", at: nowIso(deps), eventId, eventName: name }), deps);
    } else {
      await settlePayment(orderId, payment!, { source: "webhook", eventId, eventName: name }, deps);
    }
  } catch (e) {
    if (e instanceof PaymentServiceError && e.status < 500) return { status: 200, body: { ok: true, ignored: true } };
    throw e; // storage failure → 5xx so Razorpay retries
  }
  return { status: 200, body: { ok: true } };
}

// ---------------------------------------------------------------- 5. audit helpers

/** Records a failed signature check once per payment id (best effort, never blocks the response). */
async function recordVerificationFailure(orderId: string, razorpayOrderId: string, razorpayPaymentId: string, deps: PaymentDeps) {
  try {
    await mutateOrder(
      orderId,
      (order) => {
        if (order.payment.razorpayOrderId !== razorpayOrderId) return null;
        if ((order.timeline ?? []).some((t) => t.type === "verification_failed" && t.ref === razorpayPaymentId)) return null;
        const entry: OrderTimelineEntry = {
          at: nowIso(deps),
          by: SYSTEM,
          source: "checkout",
          type: "verification_failed",
          ref: razorpayPaymentId,
          note: `Checkout callback for ${razorpayPaymentId} had an invalid signature; ignored (not marked paid).`,
        };
        return { ...order, timeline: [...(order.timeline ?? []), entry] };
      },
      deps,
    );
  } catch {
    // unknown order or storage hiccup: the 400 response is what matters
  }
}

const MAX_CUSTOMER_REPORTS = 20;

/**
 * Browser report that the customer closed the Razorpay window or a payment
 * attempt failed. Never changes the payment status by itself: a reported
 * payment id is fetched from Razorpay and applied only as Razorpay reports it.
 */
export async function recordCheckoutReport(raw: unknown, deps: PaymentDeps): Promise<{ ok: true }> {
  const parsed = checkoutReportInput.safeParse(raw);
  if (!parsed.success) throw new PaymentServiceError(400, "Invalid report.", "invalid_input");
  const { orderId, razorpayOrderId, outcome, razorpayPaymentId } = parsed.data;
  const order = await loadOnlineOrder(orderId, razorpayOrderId, deps);
  if (isSettledPayment(order.payment.status)) return { ok: true };

  if (razorpayPaymentId) {
    try {
      const payment = await deps.razorpay.fetchPayment(razorpayPaymentId);
      if (payment.order_id === razorpayOrderId) await settlePayment(orderId, payment, { source: "reconcile" }, deps);
    } catch (e) {
      if (e instanceof PaymentServiceError) throw e;
      log(deps)("warn", "reported payment fetch failed", { orderId, error: (e as Error).name });
    }
  }
  if (outcome === "dismissed") {
    await mutateOrder(
      orderId,
      (o) => {
        if (isSettledPayment(o.payment.status)) return null;
        if ((o.timeline ?? []).filter((t) => t.source === "customer").length >= MAX_CUSTOMER_REPORTS) return null;
        const entry: OrderTimelineEntry = {
          at: nowIso(deps),
          by: "customer",
          source: "customer",
          type: "checkout_dismissed",
          note: "Customer closed the Razorpay payment window without completing payment (reported by browser).",
        };
        return { ...o, timeline: [...(o.timeline ?? []), entry] };
      },
      deps,
    );
  }
  return { ok: true };
}

/** Admin "Verify with Razorpay": reconciles every attempt and records who asked. */
export async function reconcileOnlineOrder(orderId: string, by: string, deps: PaymentDeps): Promise<{ before: Order["payment"]["status"]; after: Order["payment"]["status"] }> {
  const order = await deps.orders.get(orderId);
  if (!order) throw new PaymentServiceError(404, "Order not found.", "not_found");
  if (order.payment.gateway !== "razorpay" || !order.payment.razorpayOrderId) {
    throw new PaymentServiceError(400, "This order has no Razorpay payment to verify.", "not_online");
  }
  const before = order.payment.status;
  const updated = await reconcileFromGateway(order, deps);
  const attempts = updated.payment.attempts?.length ?? 0;
  await mutateOrder(
    orderId,
    (o) => ({
      ...o,
      timeline: [
        ...(o.timeline ?? []),
        {
          at: nowIso(deps),
          by,
          source: "admin",
          type: "admin_action",
          ref: o.payment.razorpayOrderId,
          note: `Verified with Razorpay: payment ${before === o.payment.status ? `unchanged (${o.payment.status})` : `${before} → ${o.payment.status}`}; ${attempts} attempt${attempts === 1 ? "" : "s"} on record.`,
        },
      ],
    }),
    deps,
  );
  return { before, after: updated.payment.status };
}
