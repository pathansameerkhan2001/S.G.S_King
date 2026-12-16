import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";

import { allowedManualPaymentStatuses, manualPaymentChangeError } from "@/lib/admin/payment-rules";
import type { Order } from "@/lib/admin/schemas";
import type { CatalogItem } from "@/lib/catalog";
import {
  confirmOnlinePayment,
  createOnlineOrder,
  getOnlinePaymentStatus,
  handleRazorpayWebhook,
  paymentStateOf,
  reconcileOnlineOrder,
  recordCheckoutReport,
  type PaymentDeps,
} from "@/lib/server/payments/checkout-service";
import type { RazorpayApi, RazorpayPayment, RazorpayRefund } from "@/lib/server/payments/razorpay";
import { ConflictError } from "@/lib/server/repo/dynamo";
import type { OrdersStore } from "@/lib/server/repo/orders";

/**
 * Payment tracking / audit trail. Every Razorpay interaction is a mock and
 * global fetch throws, so no real network call or payment can happen.
 */
globalThis.fetch = (async (input: unknown) => {
  throw new Error(`Unexpected network call in tests: ${String(input)}`);
}) as typeof fetch;

const KEY_SECRET = "tracking_test_key_secret";
const WEBHOOK_SECRET = "tracking_test_webhook_secret";

const catalog: CatalogItem[] = [
  {
    key: "product:ragi-malt",
    kind: "product",
    slug: "ragi-malt",
    name: "Ragi Malt",
    href: "/products/ragi-malt",
    categorySlug: "millet-nutrition-powders",
    images: [],
    variants: [{ id: "500g", label: "500 g", price: 199 }],
    availability: "in_stock",
    isBestseller: false,
    displayOrder: 1,
  },
];

function memoryStore() {
  const data = new Map<string, Order>();
  let writes = 0;
  const store: OrdersStore & { data: Map<string, Order>; writes: () => number } = {
    data,
    writes: () => writes,
    async get(id) {
      const o = data.get(id);
      return o ? structuredClone(o) : null;
    },
    async create(order) {
      if (data.has(order.orderId)) throw new ConflictError();
      data.set(order.orderId, structuredClone(order));
      writes++;
    },
    async replace(order, expectedVersion) {
      const cur = data.get(order.orderId);
      if (!cur || cur.version !== expectedVersion) throw new ConflictError();
      data.set(order.orderId, structuredClone({ ...order, version: expectedVersion + 1 }));
      writes++;
    },
  };
  return store;
}

type Mock = RazorpayApi & { payments: Map<string, RazorpayPayment>; receipts: Map<string, string>; fetchOrderCalls: number };
function mockRazorpay(): Mock {
  let n = 0;
  const api: Mock = {
    keyId: "rzp_test_TRACKING",
    payments: new Map(),
    receipts: new Map(),
    fetchOrderCalls: 0,
    async createOrder(params) {
      n++;
      const id = `order_TRK${String(n).padStart(7, "0")}`;
      api.receipts.set(id, params.receipt);
      return { id, entity: "order", amount: params.amount, currency: params.currency, receipt: params.receipt, status: "created" };
    },
    async fetchPayment(id) {
      const p = api.payments.get(id);
      if (!p) throw new Error("not found");
      return structuredClone(p);
    },
    async fetchOrderPayments(orderId) {
      return [...api.payments.values()].filter((p) => p.order_id === orderId).map((p) => structuredClone(p));
    },
    async fetchOrder(orderId) {
      api.fetchOrderCalls++;
      return { id: orderId, entity: "order", amount: 0, currency: "INR", receipt: api.receipts.get(orderId), status: "paid" };
    },
  };
  return api;
}

let seq = 0;
let clock = Date.parse("2026-12-16T05:00:00.000Z");
async function setup() {
  const orders = memoryStore();
  const razorpay = mockRazorpay();
  const deps: PaymentDeps = {
    razorpay,
    keySecret: KEY_SECRET,
    webhookSecret: WEBHOOK_SECRET,
    orders,
    loadCheckoutData: async () => ({ catalog, delivery: { deliveryFee: 0, freeDeliveryAbove: null } }),
    newOrderId: () => `SGS-20261216-TRK${String(++seq).padStart(5, "0")}`,
    now: () => new Date((clock += 1000)),
    log: () => undefined,
  };
  const created = await createOnlineOrder(
    {
      customer: { fullName: "Lakshmi Devi", phone: "9876543210", email: "" },
      shipping: { house: "4", street: "Main Road", area: "Bazaar", city: "Kadapa", state: "Andhra Pradesh", pincode: "516001", landmark: "", addressType: "home" },
      items: [{ itemKey: "product:ragi-malt", variantId: "500g", quantity: 2 }],
    },
    deps,
  );
  const order = () => orders.data.get(created.orderId)!;
  return { deps, orders, razorpay, created, order };
}

const pay = (over: Partial<RazorpayPayment> & { id: string; order_id: string; amount: number }): RazorpayPayment => ({
  entity: "payment",
  currency: "INR",
  status: "captured",
  method: "upi",
  ...over,
});
const sign = (o: string, p: string) => createHmac("sha256", KEY_SECRET).update(`${o}|${p}`).digest("hex");
const signBody = (b: string) => createHmac("sha256", WEBHOOK_SECRET).update(b).digest("hex");
function hook(deps: PaymentDeps, event: string, payload: Record<string, unknown>, eventId?: string) {
  const body = JSON.stringify({ event, payload });
  return handleRazorpayWebhook(body, signBody(body), deps, eventId);
}
const paymentPayload = (p: RazorpayPayment, orderId?: string) => ({
  payment: { entity: { ...p, notes: orderId ? { sgs_order_id: orderId } : [] } },
});
const isPrefix = (before: Order["timeline"], after: Order["timeline"]) => assert.deepEqual(after.slice(0, before.length), before, "timeline is append-only");

// ---------------------------------------------------------------- lifecycle

test("order creation records 'order created' and 'payment initiated' events", async () => {
  const { order, created } = await setup();
  const o = order();
  assert.equal(o.payment.status, "pending");
  assert.deepEqual(
    o.timeline.map((t) => t.type),
    ["order_created", "payment_initiated"],
  );
  assert.equal(o.timeline[1].ref, created.razorpayOrderId);
  assert.equal(o.payment.attempts, undefined);
});

test("failed attempt then successful retry: both attempts kept, status ends paid, timeline append-only", async () => {
  const { deps, razorpay, created, order } = await setup();
  const t0 = order().timeline;

  // Attempt 1 fails (payment.failed webhook).
  const failed = pay({ id: "pay_TRKFAIL0001", order_id: created.razorpayOrderId, amount: created.amountPaise, status: "failed", method: "card", error_code: "BAD_REQUEST_ERROR", error_reason: "payment_failed" });
  assert.equal((await hook(deps, "payment.failed", paymentPayload(failed, created.orderId), "evt_fail_0001")).status, 200);
  let o = order();
  assert.equal(o.payment.status, "failed");
  assert.equal(o.payment.failureReason, "BAD_REQUEST_ERROR / payment_failed");
  isPrefix(t0, o.timeline);
  const t1 = o.timeline;

  // Attempt 2 succeeds through the checkout callback (signature + API fetch).
  razorpay.payments.set("pay_TRKGOOD0001", pay({ id: "pay_TRKGOOD0001", order_id: created.razorpayOrderId, amount: created.amountPaise }));
  const res = await confirmOnlinePayment(
    { orderId: created.orderId, razorpay_order_id: created.razorpayOrderId, razorpay_payment_id: "pay_TRKGOOD0001", razorpay_signature: sign(created.razorpayOrderId, "pay_TRKGOOD0001") },
    deps,
  );
  assert.equal(res.state, "paid");
  o = order();
  isPrefix(t1, o.timeline);
  assert.equal(o.payment.status, "paid");
  assert.equal(o.status, "confirmed");
  assert.equal(o.payment.razorpayPaymentId, "pay_TRKGOOD0001");
  assert.equal(o.payment.failureReason, undefined);
  assert.deepEqual(
    o.payment.attempts!.map((a) => [a.paymentId, a.status, a.method]),
    [
      ["pay_TRKFAIL0001", "failed", "card"],
      ["pay_TRKGOOD0001", "captured", "upi"],
    ],
  );
  assert.equal(o.payment.attempts![0].errorCode, "BAD_REQUEST_ERROR");
  const types = o.timeline.map((t) => t.type);
  for (const t of ["order_created", "payment_initiated", "payment_failed", "webhook_processed", "payment_captured", "payment_verified"]) assert.ok(types.includes(t as never), `${t} recorded`);
  // Chronological: timestamps never go backwards.
  assert.ok(o.timeline.every((t, i, all) => i === 0 || all[i - 1].at <= t.at));
});

test("delayed and out-of-order webhooks never regress a paid order", async () => {
  const { deps, razorpay, created, order } = await setup();
  const good = pay({ id: "pay_TRKGOOD0002", order_id: created.razorpayOrderId, amount: created.amountPaise });
  razorpay.payments.set(good.id, good);
  await hook(deps, "payment.captured", paymentPayload(good, created.orderId), "evt_cap_0002");
  assert.equal(order().payment.status, "paid");

  // Late "authorized" for the same payment: attempt stays captured, payment stays paid.
  await hook(deps, "payment.authorized", paymentPayload({ ...good, status: "authorized" }, created.orderId), "evt_auth_0002");
  // Late "failed" for an earlier, different attempt: recorded, but payment stays paid.
  const lateFail = pay({ id: "pay_TRKLATE0002", order_id: created.razorpayOrderId, amount: created.amountPaise, status: "failed", error_code: "GATEWAY_ERROR" });
  await hook(deps, "payment.failed", paymentPayload(lateFail, created.orderId), "evt_fail_0002");

  const o = order();
  assert.equal(o.payment.status, "paid");
  assert.equal(o.status, "confirmed");
  assert.equal(o.payment.razorpayPaymentId, good.id);
  assert.equal(o.payment.attempts!.find((a) => a.paymentId === good.id)!.status, "captured");
  assert.equal(o.payment.attempts!.find((a) => a.paymentId === lateFail.id)!.status, "failed");
  const lateFailEvent = o.timeline.find((t) => t.type === "payment_failed" && t.ref === lateFail.id)!;
  assert.equal(lateFailEvent.payment, undefined, "late failure does not change the payment status");
  assert.equal(o.timeline.filter((t) => t.payment === "paid").length, 1);
});

test("duplicate webhook deliveries (same event id) are ignored without writes; new event ids are logged once", async () => {
  const { deps, orders, created, order } = await setup();
  const good = pay({ id: "pay_TRKGOOD0003", order_id: created.razorpayOrderId, amount: created.amountPaise });
  await hook(deps, "payment.captured", paymentPayload(good, created.orderId), "evt_cap_0003");
  const writes = orders.writes();
  const version = order().version;

  for (let i = 0; i < 3; i++) {
    const r = await hook(deps, "payment.captured", paymentPayload(good, created.orderId), "evt_cap_0003");
    assert.equal(r.status, 200);
    assert.equal(r.body.duplicate, true);
  }
  assert.equal(orders.writes(), writes);
  assert.equal(order().version, version);

  // order.paid is a different event for the same payment: logged once, no state change.
  await hook(deps, "order.paid", { ...paymentPayload(good, created.orderId), order: { entity: { id: created.razorpayOrderId, receipt: created.orderId } } }, "evt_ordpaid_0003");
  await hook(deps, "order.paid", { ...paymentPayload(good, created.orderId), order: { entity: { id: created.razorpayOrderId, receipt: created.orderId } } }, "evt_ordpaid_0003");
  const o = order();
  assert.equal(o.timeline.filter((t) => t.eventId === "evt_ordpaid_0003").length, 1);
  assert.match(o.timeline.at(-1)!.note!, /no change/);
  assert.equal(o.timeline.filter((t) => t.type === "payment_captured").length, 1);
});

test("authorized → captured transitions, and an authorized payment is never shown to the customer as paid", async () => {
  const { deps, created, order } = await setup();
  const p = pay({ id: "pay_TRKAUTH0004", order_id: created.razorpayOrderId, amount: created.amountPaise, status: "authorized" });
  await hook(deps, "payment.authorized", paymentPayload(p, created.orderId), "evt_auth_0004");
  assert.equal(order().payment.status, "authorized");
  assert.equal(order().status, "pending");
  assert.equal(paymentStateOf(order()), "pending");
  await hook(deps, "payment.captured", paymentPayload({ ...p, status: "captured" }, created.orderId), "evt_cap_0004");
  assert.equal(order().payment.status, "paid");
  assert.equal(order().payment.attempts!.length, 1);
  assert.equal(order().payment.attempts![0].status, "captured");
});

// ---------------------------------------------------------------- refunds

test("refund webhooks: initiated → partial → full, failed refunds revert, order found via Razorpay receipt", async () => {
  const { deps, razorpay, created, order } = await setup();
  const good = pay({ id: "pay_TRKGOOD0005", order_id: created.razorpayOrderId, amount: created.amountPaise });
  await hook(deps, "payment.captured", paymentPayload(good, created.orderId), "evt_cap_0005");
  const half = Math.floor(created.amountPaise / 2);
  // Refund payloads carry no order entity and (here) no notes: the order is resolved via the Razorpay order receipt.
  const refundPayload = (r: RazorpayRefund, amountRefunded: number) => ({
    refund: { entity: r },
    payment: { entity: { ...good, amount_refunded: amountRefunded, notes: [] } },
  });

  const r1: RazorpayRefund = { id: "rfnd_TRK000001", entity: "refund", payment_id: good.id, amount: half, status: "pending" };
  await hook(deps, "refund.created", refundPayload(r1, 0), "evt_rf_c1");
  assert.equal(order().payment.status, "refund_pending");
  assert.ok(razorpay.fetchOrderCalls > 0);

  // Duplicate delivery is ignored.
  const v = order().version;
  await hook(deps, "refund.created", refundPayload(r1, 0), "evt_rf_c1");
  assert.equal(order().version, v);

  await hook(deps, "refund.processed", refundPayload({ ...r1, status: "processed" }, half), "evt_rf_p1");
  let o = order();
  assert.equal(o.payment.status, "paid", "partial refund keeps the order paid");
  assert.equal(o.payment.refundedPaise, half);

  const r2: RazorpayRefund = { id: "rfnd_TRK000002", entity: "refund", payment_id: good.id, amount: created.amountPaise - half, status: "pending" };
  await hook(deps, "refund.created", refundPayload(r2, half), "evt_rf_c2");
  assert.equal(order().payment.status, "refund_pending");
  await hook(deps, "refund.failed", refundPayload({ ...r2, status: "failed" }, half), "evt_rf_f2");
  assert.equal(order().payment.status, "paid", "a failed refund reverts to paid");

  const r3: RazorpayRefund = { ...r2, id: "rfnd_TRK000003", status: "processed" };
  await hook(deps, "refund.processed", refundPayload(r3, created.amountPaise), "evt_rf_p3");
  o = order();
  assert.equal(o.payment.status, "refunded");
  assert.equal(o.payment.refundedPaise, created.amountPaise);
  assert.deepEqual(
    o.payment.refunds!.map((r) => [r.refundId, r.status]),
    [
      ["rfnd_TRK000001", "processed"],
      ["rfnd_TRK000002", "failed"],
      ["rfnd_TRK000003", "processed"],
    ],
  );
  for (const t of ["refund_initiated", "refund_completed", "refund_failed"]) assert.ok(o.timeline.some((e) => e.type === t), `${t} recorded`);
  assert.equal(paymentStateOf(o), "paid", "customer receipt stays valid after a refund");
});

test("reconciliation picks up a refund already processed at Razorpay", async () => {
  const { deps, razorpay, created, order } = await setup();
  razorpay.payments.set("pay_TRKGOOD0006", pay({ id: "pay_TRKGOOD0006", order_id: created.razorpayOrderId, amount: created.amountPaise }));
  await getOnlinePaymentStatus({ orderId: created.orderId, razorpayOrderId: created.razorpayOrderId }, deps);
  assert.equal(order().payment.status, "paid");
  razorpay.payments.set("pay_TRKGOOD0006", pay({ id: "pay_TRKGOOD0006", order_id: created.razorpayOrderId, amount: created.amountPaise, status: "refunded", amount_refunded: created.amountPaise }));
  await reconcileOnlineOrder(created.orderId, "admin@example.com", deps);
  const o = order();
  assert.equal(o.payment.status, "refunded");
  assert.equal(o.payment.attempts![0].status, "refunded");
  const last = o.timeline.at(-1)!;
  assert.equal(last.type, "admin_action");
  assert.equal(last.by, "admin@example.com");
  assert.match(last.note!, /paid → refunded/);
});

// ---------------------------------------------------------------- browser reports + admin

test("customer 'closed the window' report is audited but never changes the payment status", async () => {
  const { deps, created, order } = await setup();
  await recordCheckoutReport({ orderId: created.orderId, razorpayOrderId: created.razorpayOrderId, outcome: "dismissed" }, deps);
  const o = order();
  assert.equal(o.payment.status, "pending");
  assert.equal(o.timeline.at(-1)!.type, "checkout_dismissed");
  assert.equal(o.timeline.at(-1)!.source, "customer");
  await assert.rejects(recordCheckoutReport({ orderId: created.orderId, razorpayOrderId: "order_WRONG00001", outcome: "dismissed" }, deps));
  await assert.rejects(recordCheckoutReport({ orderId: created.orderId, razorpayOrderId: created.razorpayOrderId, outcome: "paid" }, deps));
});

test("a reported failed payment id is fetched from Razorpay and recorded only as Razorpay reports it", async () => {
  const { deps, razorpay, created, order } = await setup();
  razorpay.payments.set("pay_TRKREP00007", pay({ id: "pay_TRKREP00007", order_id: created.razorpayOrderId, amount: created.amountPaise, status: "failed", error_code: "BAD_REQUEST_ERROR" }));
  await recordCheckoutReport({ orderId: created.orderId, razorpayOrderId: created.razorpayOrderId, outcome: "failed", razorpayPaymentId: "pay_TRKREP00007" }, deps);
  assert.equal(order().payment.status, "failed");
  assert.equal(order().payment.attempts![0].paymentId, "pay_TRKREP00007");

  // A payment id that Razorpay doesn't know (or belongs elsewhere) changes nothing.
  const before = structuredClone(order());
  await recordCheckoutReport({ orderId: created.orderId, razorpayOrderId: created.razorpayOrderId, outcome: "failed", razorpayPaymentId: "pay_TRKFAKE0007" }, deps);
  assert.deepEqual(order().payment, before.payment);
});

test("admin manual payment changes: never paid/authorized for Razorpay orders; refunds and cancellations allowed", () => {
  const online = (status: Order["payment"]["status"]) => ({ payment: { method: "online" as const, gateway: "razorpay" as const, status } });
  assert.deepEqual(allowedManualPaymentStatuses(online("pending")), ["pending", "cancelled"]);
  assert.deepEqual(allowedManualPaymentStatuses(online("paid")), ["paid", "refund_pending", "refunded"]);
  assert.deepEqual(allowedManualPaymentStatuses(online("authorized")), ["authorized"]);
  assert.match(manualPaymentChangeError(online("pending"), "paid")!, /only be marked paid or authorized by Razorpay/);
  assert.match(manualPaymentChangeError(online("failed"), "authorized")!, /Razorpay/);
  assert.equal(manualPaymentChangeError(online("paid"), "refunded"), null);
  assert.notEqual(manualPaymentChangeError(online("refunded"), "paid"), null);
  // Legacy non-gateway orders keep manual control.
  assert.equal(manualPaymentChangeError({ payment: { method: "cod", status: "pending" } }, "paid"), null);
});

test("customer view: cancelled shows as not completed; webhook replays without an event id write nothing", async () => {
  const { deps, orders, created, order } = await setup();
  const o = order();
  assert.equal(paymentStateOf({ ...o, payment: { ...o.payment, status: "cancelled" } }), "failed");
  const p = pay({ id: "pay_TRKGOOD0009", order_id: created.razorpayOrderId, amount: created.amountPaise });
  await hook(deps, "payment.captured", paymentPayload(p, created.orderId));
  const writes = orders.writes();
  await hook(deps, "payment.captured", paymentPayload(p, created.orderId));
  assert.equal(orders.writes(), writes);
});
