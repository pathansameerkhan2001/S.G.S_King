import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { NextRequest } from "next/server";

import type { Order } from "@/lib/admin/schemas";
import type { CatalogItem } from "@/lib/catalog";
import {
  confirmOnlinePayment,
  createOnlineOrder,
  getOnlinePaymentStatus,
  handleRazorpayWebhook,
  PaymentServiceError,
  type PaymentDeps,
} from "@/lib/server/payments/checkout-service";
import { priceCart, PricingError } from "@/lib/server/payments/pricing";
import { createRazorpayApi, verifyPaymentSignature, verifyWebhookSignature, type RazorpayApi, type RazorpayPayment } from "@/lib/server/payments/razorpay";
import { ConflictError } from "@/lib/server/repo/dynamo";
import type { OrdersStore } from "@/lib/server/repo/orders";

/**
 * Non-charging tests: every Razorpay interaction is a mock. Global fetch is
 * replaced so any accidental real network call fails the test run.
 */
globalThis.fetch = (async (input: unknown) => {
  throw new Error(`Unexpected network call in tests: ${String(input)}`);
}) as typeof fetch;

const KEY_SECRET = "unit_test_key_secret_not_real";
const WEBHOOK_SECRET = "unit_test_webhook_secret";

// ---------------------------------------------------------------- fixtures

const catalog: CatalogItem[] = [
  {
    key: "product:mango-pickle",
    kind: "product",
    slug: "mango-pickle",
    sku: "SGS-MP",
    name: "Mango Pickle",
    href: "/products/mango-pickle",
    categorySlug: "pickles",
    images: [],
    variants: [
      { id: "250g", label: "250 g", price: 180, mrp: 200 },
      { id: "500g", label: "500 g", price: 340, stock: 3 },
    ],
    availability: "in_stock",
    isBestseller: false,
    displayOrder: 1,
  },
  {
    key: "combo:festive-box",
    kind: "combo",
    slug: "festive-box",
    name: "Festive Box",
    href: "/combos/festive-box",
    categorySlug: null,
    images: [],
    variants: [{ id: "default", label: "Box", price: 999.5 }],
    availability: "in_stock",
    isBestseller: false,
    displayOrder: 2,
  },
  {
    key: "product:sold-out",
    kind: "product",
    slug: "sold-out",
    name: "Sold Out Item",
    href: "/products/sold-out",
    categorySlug: "pickles",
    images: [],
    variants: [{ id: "default", label: "1 kg", price: 500 }],
    availability: "out_of_stock",
    isBestseller: false,
    displayOrder: 3,
  },
  {
    key: "product:placeholder",
    kind: "product",
    slug: "placeholder",
    name: "Placeholder Item",
    href: "/products/placeholder",
    categorySlug: "pickles",
    images: [],
    variants: [{ id: "default", label: "1 kg", price: 100 }],
    availability: "in_stock",
    isBestseller: false,
    displayOrder: 4,
    isDemo: true,
  },
];

const customer = { fullName: "Asha Rao", phone: "98765 43210", email: "asha@example.com" };
const shipping = { house: "12", street: "MG Road", area: "Kothapet", city: "Kurnool", state: "Andhra Pradesh", pincode: "518001", landmark: "", addressType: "home" };
const checkout = (items: { itemKey: string; variantId: string; quantity: number }[], extra: Record<string, unknown> = {}) => ({ customer, shipping, items, ...extra });

function memoryStore() {
  const data = new Map<string, Order>();
  let conflictOnce = false;
  const store: OrdersStore & { data: Map<string, Order>; failNextReplaceWithConflict(): void; writes: number } = {
    data,
    writes: 0,
    failNextReplaceWithConflict() {
      conflictOnce = true;
    },
    async get(id) {
      const o = data.get(id);
      return o ? structuredClone(o) : null;
    },
    async create(order) {
      if (data.has(order.orderId)) throw new ConflictError();
      data.set(order.orderId, structuredClone(order));
      store.writes++;
    },
    async replace(order, expectedVersion) {
      const cur = data.get(order.orderId);
      if (!cur || cur.version !== expectedVersion) throw new ConflictError();
      if (conflictOnce) {
        conflictOnce = false;
        // Simulate a concurrent writer winning the race.
        data.set(order.orderId, { ...cur, version: cur.version + 1 });
        throw new ConflictError();
      }
      data.set(order.orderId, structuredClone({ ...order, version: expectedVersion + 1 }));
      store.writes++;
    },
  };
  return store;
}

type MockRazorpay = RazorpayApi & { calls: { createOrder: number; fetchPayment: number; fetchOrderPayments: number }; payments: Map<string, RazorpayPayment>; orderAmountOverride?: number };

function mockRazorpay(): MockRazorpay {
  let n = 0;
  const api: MockRazorpay = {
    keyId: "rzp_live_PUBLICKEYID",
    calls: { createOrder: 0, fetchPayment: 0, fetchOrderPayments: 0 },
    payments: new Map(),
    async createOrder(params) {
      api.calls.createOrder++;
      n++;
      return { id: `order_TEST${String(n).padStart(6, "0")}`, entity: "order", amount: api.orderAmountOverride ?? params.amount, currency: params.currency, receipt: params.receipt, status: "created", notes: params.notes };
    },
    async fetchPayment(id) {
      api.calls.fetchPayment++;
      const p = api.payments.get(id);
      if (!p) throw new Error("not found");
      return p;
    },
    async fetchOrderPayments(orderId) {
      api.calls.fetchOrderPayments++;
      return [...api.payments.values()].filter((p) => p.order_id === orderId);
    },
  };
  return api;
}

let idSeq = 0;
function setup(overrides: Partial<PaymentDeps> = {}) {
  const orders = memoryStore();
  const razorpay = mockRazorpay();
  const logs: { level: string; message: string; meta?: Record<string, unknown> }[] = [];
  const deps: PaymentDeps = {
    razorpay,
    keySecret: KEY_SECRET,
    webhookSecret: WEBHOOK_SECRET,
    orders,
    loadCheckoutData: async () => ({ catalog, delivery: { deliveryFee: 50, freeDeliveryAbove: 1000 } }),
    newOrderId: () => `SGS-20261215-T${String(++idSeq).padStart(5, "0")}`,
    log: (level, message, meta) => logs.push({ level, message, meta }),
    ...overrides,
  };
  return { deps, orders, razorpay, logs };
}

const sign = (orderId: string, paymentId: string, secret = KEY_SECRET) => createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
const signBody = (body: string, secret = WEBHOOK_SECRET) => createHmac("sha256", secret).update(body).digest("hex");

function payment(over: Partial<RazorpayPayment> & { id: string; order_id: string; amount: number }): RazorpayPayment {
  return { entity: "payment", currency: "INR", status: "captured", method: "upi", ...over };
}

async function rejects(p: Promise<unknown>, status: number, code?: string) {
  await assert.rejects(p, (e: unknown) => {
    assert.ok(e instanceof PaymentServiceError, `expected PaymentServiceError, got ${String(e)}`);
    assert.equal(e.status, status);
    if (code) assert.equal(e.code, code);
    return true;
  });
}

// ---------------------------------------------------------------- pricing

test("priceCart uses catalogue prices, merges duplicate lines and applies delivery rules", () => {
  const priced = priceCart(
    [
      { itemKey: "product:mango-pickle", variantId: "250g", quantity: 1 },
      { itemKey: "product:mango-pickle", variantId: "250g", quantity: 1 },
      { itemKey: "combo:festive-box", variantId: "default", quantity: 1 },
    ],
    catalog,
    { deliveryFee: 50, freeDeliveryAbove: 2000 },
  );
  assert.equal(priced.items.length, 2);
  assert.equal(priced.items[0].quantity, 2);
  assert.equal(priced.subtotal, 1359.5);
  assert.equal(priced.delivery, 50);
  assert.equal(priced.amountPaise, 140950);
  assert.equal(priced.items[1].comboId, "festive-box");

  const free = priceCart([{ itemKey: "combo:festive-box", variantId: "default", quantity: 3 }], catalog, { deliveryFee: 50, freeDeliveryAbove: 2000 });
  assert.equal(free.delivery, 0);
  const noFee = priceCart([{ itemKey: "product:mango-pickle", variantId: "250g", quantity: 1 }], catalog, { deliveryFee: null, freeDeliveryAbove: null });
  assert.equal(noFee.amountPaise, 18000);
});

test("priceCart rejects unknown, unavailable, placeholder, over-quantity and over-stock lines", () => {
  const code = (fn: () => unknown) => {
    try {
      fn();
    } catch (e) {
      assert.ok(e instanceof PricingError);
      return e.code;
    }
    assert.fail("expected PricingError");
  };
  const rules = { deliveryFee: 0 };
  assert.equal(code(() => priceCart([], catalog, rules)), "empty");
  assert.equal(code(() => priceCart([{ itemKey: "product:nope", variantId: "x", quantity: 1 }], catalog, rules)), "unknown_item");
  assert.equal(code(() => priceCart([{ itemKey: "product:mango-pickle", variantId: "1kg", quantity: 1 }], catalog, rules)), "unknown_variant");
  assert.equal(code(() => priceCart([{ itemKey: "product:sold-out", variantId: "default", quantity: 1 }], catalog, rules)), "unavailable");
  assert.equal(code(() => priceCart([{ itemKey: "product:placeholder", variantId: "default", quantity: 1 }], catalog, rules)), "not_sellable_online");
  assert.equal(code(() => priceCart([{ itemKey: "product:mango-pickle", variantId: "250g", quantity: 21 }], catalog, rules)), "quantity");
  assert.equal(code(() => priceCart([{ itemKey: "product:mango-pickle", variantId: "250g", quantity: 0 }], catalog, rules)), "quantity");
  assert.equal(code(() => priceCart([{ itemKey: "product:mango-pickle", variantId: "250g", quantity: 1.5 }], catalog, rules)), "quantity");
  assert.equal(code(() => priceCart([{ itemKey: "product:mango-pickle", variantId: "500g", quantity: 4 }], catalog, rules)), "stock");
  // Splitting a line in two must not bypass the per-item limit.
  assert.equal(
    code(() =>
      priceCart(
        [
          { itemKey: "product:mango-pickle", variantId: "250g", quantity: 15 },
          { itemKey: "product:mango-pickle", variantId: "250g", quantity: 15 },
        ],
        catalog,
        rules,
      ),
    ),
    "quantity",
  );
});

// ---------------------------------------------------------------- signatures

test("payment signature verification (HMAC SHA-256) accepts only the exact order/payment pair and secret", () => {
  const sig = sign("order_ABC123456", "pay_XYZ123456");
  assert.equal(verifyPaymentSignature({ razorpayOrderId: "order_ABC123456", razorpayPaymentId: "pay_XYZ123456", signature: sig }, KEY_SECRET), true);
  assert.equal(verifyPaymentSignature({ razorpayOrderId: "order_ABC123456", razorpayPaymentId: "pay_XYZ123456", signature: sig.toUpperCase() }, KEY_SECRET), true);
  assert.equal(verifyPaymentSignature({ razorpayOrderId: "order_OTHER1234", razorpayPaymentId: "pay_XYZ123456", signature: sig }, KEY_SECRET), false);
  assert.equal(verifyPaymentSignature({ razorpayOrderId: "order_ABC123456", razorpayPaymentId: "pay_OTHER1234", signature: sig }, KEY_SECRET), false);
  assert.equal(verifyPaymentSignature({ razorpayOrderId: "order_ABC123456", razorpayPaymentId: "pay_XYZ123456", signature: sig }, "wrong-secret"), false);
  assert.equal(verifyPaymentSignature({ razorpayOrderId: "order_ABC123456", razorpayPaymentId: "pay_XYZ123456", signature: "not-hex" }, KEY_SECRET), false);
  assert.equal(verifyPaymentSignature({ razorpayOrderId: "order_ABC123456", razorpayPaymentId: "pay_XYZ123456", signature: sig }, ""), false);
});

test("webhook signature verification uses the raw body and the webhook secret", () => {
  const body = JSON.stringify({ event: "payment.captured" });
  assert.equal(verifyWebhookSignature(body, signBody(body), WEBHOOK_SECRET), true);
  assert.equal(verifyWebhookSignature(body + " ", signBody(body), WEBHOOK_SECRET), false);
  assert.equal(verifyWebhookSignature(body, signBody(body, "other"), WEBHOOK_SECRET), false);
  assert.equal(verifyWebhookSignature(body, null, WEBHOOK_SECRET), false);
  assert.equal(verifyWebhookSignature(body, signBody(body), undefined), false);
});

test("Razorpay REST client sends Basic auth to the Orders API and never exposes the secret in errors", async () => {
  const seen: { url: string; init: RequestInit }[] = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    seen.push({ url, init });
    if (url.endsWith("/orders")) return new Response(JSON.stringify({ id: "order_MOCK123456", entity: "order", amount: 18000, currency: "INR", status: "created" }), { status: 200 });
    return new Response(JSON.stringify({ error: { code: "BAD_REQUEST_ERROR", description: "The id provided does not exist" } }), { status: 400 });
  }) as unknown as typeof fetch;
  const api = createRazorpayApi({ keyId: "rzp_live_KEYID", keySecret: "s3cr3t" }, fakeFetch);
  const order = await api.createOrder({ amount: 18000, currency: "INR", receipt: "SGS-1" });
  assert.equal(order.id, "order_MOCK123456");
  assert.equal(seen[0].url, "https://api.razorpay.com/v1/orders");
  assert.equal((seen[0].init.headers as Record<string, string>).Authorization, `Basic ${Buffer.from("rzp_live_KEYID:s3cr3t").toString("base64")}`);
  await assert.rejects(api.fetchPayment("pay_MISSING123"), (e: Error) => {
    assert.match(e.message, /BAD_REQUEST_ERROR/);
    assert.doesNotMatch(e.message, /s3cr3t/);
    return true;
  });
  await assert.rejects(api.fetchPayment("../orders"), /Invalid id/);
});

// ---------------------------------------------------------------- create order

test("createOnlineOrder charges the server-calculated amount, ignores browser prices and stores a pending order", async () => {
  const { deps, orders, razorpay } = setup();
  const res = await createOnlineOrder(
    {
      ...checkout([{ itemKey: "product:mango-pickle", variantId: "250g", quantity: 2, price: 1, unitPrice: 1 } as never]),
      expectedTotal: 1,
      amount: 100,
      total: 1,
    },
    deps,
  );
  assert.equal(res.amountPaise, 41000); // 2 × ₹180 + ₹50 delivery
  assert.equal(res.priceChanged, true);
  assert.equal(res.keyId, "rzp_live_PUBLICKEYID");
  assert.equal(razorpay.calls.createOrder, 1);
  assert.doesNotMatch(JSON.stringify(res), new RegExp(KEY_SECRET));

  const stored = orders.data.get(res.orderId)!;
  assert.equal(stored.status, "pending");
  assert.equal(stored.payment.status, "pending");
  assert.equal(stored.payment.method, "online");
  assert.equal(stored.payment.razorpayOrderId, res.razorpayOrderId);
  assert.equal(stored.payment.amountPaise, 41000);
  assert.deepEqual(stored.totals, { subtotal: 360, discount: 0, delivery: 50, total: 410 });
  assert.equal(stored.customer.phone, "9876543210");
  assert.equal(stored.items[0].unitPrice, 180);
  assert.ok(stored.createdAt && stored.updatedAt);

  const same = await createOnlineOrder({ ...checkout([{ itemKey: "product:mango-pickle", variantId: "250g", quantity: 2 }]), expectedTotal: 410 }, deps);
  assert.equal(same.priceChanged, false);
});

test("createOnlineOrder rejects invalid input and unpriceable carts without calling Razorpay", async () => {
  const { deps, orders, razorpay } = setup();
  await rejects(createOnlineOrder(checkout([{ itemKey: "product:mango-pickle", variantId: "250g", quantity: 1 }], { customer: { ...customer, phone: "12345" } }), deps), 400, "invalid_input");
  await rejects(createOnlineOrder(checkout([]), deps), 400, "invalid_input");
  await rejects(createOnlineOrder(checkout([{ itemKey: "product:sold-out", variantId: "default", quantity: 1 }]), deps), 409, "unavailable");
  await rejects(createOnlineOrder(checkout([{ itemKey: "product:ghost", variantId: "default", quantity: 1 }]), deps), 409, "unknown_item");
  assert.equal(razorpay.calls.createOrder, 0);
  assert.equal(orders.data.size, 0);
});

test("createOnlineOrder refuses a gateway order whose amount differs from the server amount", async () => {
  const { deps, orders, razorpay } = setup();
  razorpay.orderAmountOverride = 100;
  await rejects(createOnlineOrder(checkout([{ itemKey: "product:mango-pickle", variantId: "250g", quantity: 1 }]), deps), 502, "gateway_mismatch");
  assert.equal(orders.data.size, 0);
});

// ---------------------------------------------------------------- verify (browser callback)

async function pendingOrder(ctx = setup()) {
  const created = await createOnlineOrder(checkout([{ itemKey: "product:mango-pickle", variantId: "250g", quantity: 1 }]), ctx.deps);
  return { ...ctx, created };
}

test("a verified, captured payment marks the order paid and confirmed", async () => {
  const { deps, orders, razorpay, created } = await pendingOrder();
  razorpay.payments.set("pay_GOOD000001", payment({ id: "pay_GOOD000001", order_id: created.razorpayOrderId, amount: created.amountPaise }));
  const res = await confirmOnlinePayment(
    { orderId: created.orderId, razorpay_order_id: created.razorpayOrderId, razorpay_payment_id: "pay_GOOD000001", razorpay_signature: sign(created.razorpayOrderId, "pay_GOOD000001") },
    deps,
  );
  assert.equal(res.state, "paid");
  assert.equal(res.order.razorpayPaymentId, "pay_GOOD000001");
  const o = orders.data.get(created.orderId)!;
  assert.equal(o.status, "confirmed");
  assert.equal(o.payment.status, "paid");
  assert.equal(o.payment.reference, "pay_GOOD000001");
  assert.ok(o.payment.paidAt);
  assert.equal(o.payment.razorpayMethod, "upi");
  assert.equal(o.version, 2);

  // The verified view carries everything the payment receipt needs.
  assert.equal(res.order.paymentState, "paid");
  assert.equal(res.order.paidAt, o.payment.paidAt);
  assert.equal(res.order.paymentMethod, "upi");
  assert.deepEqual(res.order.customer, { name: "Asha Rao", phone: "9876543210", email: "asha@example.com" });
  assert.ok(res.order.items.every((i) => typeof i.unitPrice === "number" && i.unitPrice > 0));
  assert.ok(res.order.items.every((i) => i.mrp === undefined || i.mrp > i.unitPrice!), "MRP kept only when above the price");
  assert.equal(res.order.totals.discount, 0);
});

test("unpaid orders expose no paid-at time or payment method (no receipt data)", async () => {
  const { deps, created } = await pendingOrder();
  const res = await getOnlinePaymentStatus({ orderId: created.orderId, razorpayOrderId: created.razorpayOrderId }, deps);
  assert.equal(res.state, "pending");
  assert.equal(res.order.paidAt, undefined);
  assert.equal(res.order.paymentMethod, undefined);
  assert.equal(res.order.razorpayPaymentId, undefined);
});

test("an invalid signature is rejected, never changes payment state, and is audited once", async () => {
  const { deps, orders, razorpay, created, logs } = await pendingOrder();
  razorpay.payments.set("pay_GOOD000001", payment({ id: "pay_GOOD000001", order_id: created.razorpayOrderId, amount: created.amountPaise }));
  const before = structuredClone(orders.data.get(created.orderId));
  for (const signature of [sign(created.razorpayOrderId, "pay_GOOD000001", "attacker-secret"), sign("order_OTHER00001", "pay_GOOD000001"), "0".repeat(64)]) {
    await rejects(
      confirmOnlinePayment({ orderId: created.orderId, razorpay_order_id: created.razorpayOrderId, razorpay_payment_id: "pay_GOOD000001", razorpay_signature: signature }, deps),
      400,
      "invalid_signature",
    );
  }
  const after = orders.data.get(created.orderId)!;
  // Status, payment and items are untouched; the only change is one audit entry (de-duplicated per payment id).
  assert.equal(after.status, before!.status);
  assert.deepEqual(after.payment, before!.payment);
  assert.deepEqual(after.items, before!.items);
  const added = after.timeline.slice(before!.timeline.length);
  assert.equal(added.length, 1);
  assert.equal(added[0].type, "verification_failed");
  assert.equal(added[0].ref, "pay_GOOD000001");
  assert.equal(added[0].payment, undefined);
  assert.equal(razorpay.calls.fetchPayment, 0);
  assert.ok(logs.every((l) => !JSON.stringify(l).includes(KEY_SECRET)));
});

test("a frontend 'success' callback alone cannot mark an order paid", async () => {
  const { deps, orders, razorpay, created } = await pendingOrder();
  const input = { orderId: created.orderId, razorpay_order_id: created.razorpayOrderId, razorpay_payment_id: "pay_GHOST00001", razorpay_signature: sign(created.razorpayOrderId, "pay_GHOST00001") };

  // Signature valid but Razorpay API unreachable → stays pending.
  const unreachable = await confirmOnlinePayment(input, deps);
  assert.equal(unreachable.state, "pending");
  assert.equal(orders.data.get(created.orderId)!.payment.status, "pending");

  // Razorpay reports the payment only authorized → "authorized", not paid (customer still sees pending).
  razorpay.payments.set("pay_GHOST00001", payment({ id: "pay_GHOST00001", order_id: created.razorpayOrderId, amount: created.amountPaise, status: "authorized" }));
  assert.equal((await confirmOnlinePayment(input, deps)).state, "pending");
  assert.equal(orders.data.get(created.orderId)!.payment.status, "authorized");

  // Captured, but for a different amount → not paid; flagged for review.
  razorpay.payments.set("pay_GHOST00001", payment({ id: "pay_GHOST00001", order_id: created.razorpayOrderId, amount: 100 }));
  assert.equal((await confirmOnlinePayment(input, deps)).state, "pending");
  const o = orders.data.get(created.orderId)!;
  assert.notEqual(o.payment.status, "paid");
  assert.equal(o.status, "pending");
  assert.ok(o.timeline.some((t) => /Manual review/.test(t.note ?? "")));
});

test("a signed payment for another order cannot confirm this order", async () => {
  const ctx = setup();
  const a = await pendingOrder(ctx);
  const b = await createOnlineOrder(checkout([{ itemKey: "product:mango-pickle", variantId: "250g", quantity: 1 }]), ctx.deps);
  ctx.razorpay.payments.set("pay_FORB000001", payment({ id: "pay_FORB000001", order_id: b.razorpayOrderId, amount: b.amountPaise }));
  await rejects(
    confirmOnlinePayment(
      { orderId: a.created.orderId, razorpay_order_id: b.razorpayOrderId, razorpay_payment_id: "pay_FORB000001", razorpay_signature: sign(b.razorpayOrderId, "pay_FORB000001") },
      ctx.deps,
    ),
    404,
    "not_found",
  );
  assert.equal(ctx.orders.data.get(a.created.orderId)!.payment.status, "pending");
});

test("duplicate payment callbacks are idempotent", async () => {
  const { deps, orders, razorpay, created } = await pendingOrder();
  razorpay.payments.set("pay_DUPE000001", payment({ id: "pay_DUPE000001", order_id: created.razorpayOrderId, amount: created.amountPaise }));
  const input = { orderId: created.orderId, razorpay_order_id: created.razorpayOrderId, razorpay_payment_id: "pay_DUPE000001", razorpay_signature: sign(created.razorpayOrderId, "pay_DUPE000001") };
  const results = await Promise.all([confirmOnlinePayment(input, deps), confirmOnlinePayment(input, deps), confirmOnlinePayment(input, deps)]);
  assert.ok(results.every((r) => r.state === "paid"));
  await confirmOnlinePayment(input, deps);
  const o = orders.data.get(created.orderId)!;
  assert.equal(o.timeline.filter((t) => t.payment === "paid").length, 1);
  assert.equal(orders.data.size, 1);
});

test("a write conflict (concurrent webhook) is retried without double-processing", async () => {
  const { deps, orders, razorpay, created } = await pendingOrder();
  razorpay.payments.set("pay_RACE000001", payment({ id: "pay_RACE000001", order_id: created.razorpayOrderId, amount: created.amountPaise }));
  orders.failNextReplaceWithConflict();
  const res = await confirmOnlinePayment(
    { orderId: created.orderId, razorpay_order_id: created.razorpayOrderId, razorpay_payment_id: "pay_RACE000001", razorpay_signature: sign(created.razorpayOrderId, "pay_RACE000001") },
    deps,
  );
  assert.equal(res.state, "paid");
  assert.equal(orders.data.get(created.orderId)!.timeline.filter((t) => t.payment === "paid").length, 1);
});

test("failed payment is recorded, and a later successful retry on the same order is accepted", async () => {
  const { deps, orders, razorpay, created } = await pendingOrder();
  const failedBody = JSON.stringify({
    event: "payment.failed",
    payload: { payment: { entity: payment({ id: "pay_FAIL000001", order_id: created.razorpayOrderId, amount: created.amountPaise, status: "failed", error_code: "BAD_REQUEST_ERROR", error_reason: "payment_declined", notes: { sgs_order_id: created.orderId } }) } },
  });
  assert.equal((await handleRazorpayWebhook(failedBody, signBody(failedBody), deps)).status, 200);
  let o = orders.data.get(created.orderId)!;
  assert.equal(o.payment.status, "failed");
  assert.equal(o.status, "pending");
  assert.match(o.payment.failureReason ?? "", /payment_declined/);

  razorpay.payments.set("pay_RETRY00001", payment({ id: "pay_RETRY00001", order_id: created.razorpayOrderId, amount: created.amountPaise }));
  const res = await confirmOnlinePayment(
    { orderId: created.orderId, razorpay_order_id: created.razorpayOrderId, razorpay_payment_id: "pay_RETRY00001", razorpay_signature: sign(created.razorpayOrderId, "pay_RETRY00001") },
    deps,
  );
  assert.equal(res.state, "paid");
  o = orders.data.get(created.orderId)!;
  assert.equal(o.payment.razorpayPaymentId, "pay_RETRY00001");

  // A late failure event for the old attempt must not undo the paid state.
  await handleRazorpayWebhook(failedBody, signBody(failedBody), deps);
  assert.equal(orders.data.get(created.orderId)!.payment.status, "paid");
});

// ---------------------------------------------------------------- webhook

test("webhook: unsigned or mis-signed events are rejected; unconfigured secret fails closed", async () => {
  const { deps, orders, created } = await pendingOrder();
  const body = JSON.stringify({ event: "order.paid", payload: { order: { entity: { id: created.razorpayOrderId, receipt: created.orderId } }, payment: { entity: payment({ id: "pay_EVIL000001", order_id: created.razorpayOrderId, amount: created.amountPaise }) } } });
  assert.equal((await handleRazorpayWebhook(body, null, deps)).status, 400);
  assert.equal((await handleRazorpayWebhook(body, signBody(body, "guess"), deps)).status, 400);
  assert.equal((await handleRazorpayWebhook(body, signBody(body), { ...deps, webhookSecret: undefined })).status, 503);
  assert.equal(orders.data.get(created.orderId)!.payment.status, "pending");
});

test("webhook: signed order.paid confirms the order (browser closed) and replays are harmless", async () => {
  const { deps, orders, created } = await pendingOrder();
  const body = JSON.stringify({
    event: "order.paid",
    payload: {
      order: { entity: { id: created.razorpayOrderId, receipt: created.orderId } },
      payment: { entity: payment({ id: "pay_HOOK000001", order_id: created.razorpayOrderId, amount: created.amountPaise }) },
    },
  });
  const first = await handleRazorpayWebhook(body, signBody(body), deps);
  assert.equal(first.status, 200);
  const replay = await handleRazorpayWebhook(body, signBody(body), deps);
  assert.equal(replay.status, 200);
  const o = orders.data.get(created.orderId)!;
  assert.equal(o.payment.status, "paid");
  assert.equal(o.status, "confirmed");
  assert.equal(o.timeline.filter((t) => t.payment === "paid").length, 1);
  assert.match(o.timeline.at(-1)!.note ?? "", /webhook/i);
  assert.equal(o.timeline.at(-1)!.type, "webhook_processed");
});

test("webhook: wrong amount, unknown orders and unrelated events are ignored safely", async () => {
  const { deps, orders, created } = await pendingOrder();
  const wrongAmount = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: payment({ id: "pay_LOW0000001", order_id: created.razorpayOrderId, amount: 1, notes: { sgs_order_id: created.orderId } }) } } });
  assert.equal((await handleRazorpayWebhook(wrongAmount, signBody(wrongAmount), deps)).status, 200);
  assert.equal(orders.data.get(created.orderId)!.payment.status, "pending");

  const unknown = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: payment({ id: "pay_UNK0000001", order_id: "order_UNKNOWN001", amount: 100, notes: { sgs_order_id: "SGS-20990101-NOPE" } }) } } });
  assert.deepEqual((await handleRazorpayWebhook(unknown, signBody(unknown), deps)).body, { ok: true, ignored: true });

  const other = JSON.stringify({ event: "refund.created", payload: {} });
  assert.deepEqual((await handleRazorpayWebhook(other, signBody(other), deps)).body, { ok: true, ignored: true });
  assert.equal(orders.data.size, 1);
});

// ---------------------------------------------------------------- status / reconciliation

test("status endpoint reconciles a captured payment via the Razorpay API and requires both ids", async () => {
  const { deps, orders, razorpay, created } = await pendingOrder();
  assert.equal((await getOnlinePaymentStatus({ orderId: created.orderId, razorpayOrderId: created.razorpayOrderId }, deps)).state, "pending");
  razorpay.payments.set("pay_LATE000001", payment({ id: "pay_LATE000001", order_id: created.razorpayOrderId, amount: created.amountPaise }));
  const res = await getOnlinePaymentStatus({ orderId: created.orderId, razorpayOrderId: created.razorpayOrderId }, deps);
  assert.equal(res.state, "paid");
  assert.equal(orders.data.get(created.orderId)!.payment.razorpayPaymentId, "pay_LATE000001");
  await rejects(getOnlinePaymentStatus({ orderId: created.orderId, razorpayOrderId: "order_WRONG00001" }, deps), 404);
  await rejects(getOnlinePaymentStatus({ orderId: "../etc", razorpayOrderId: created.razorpayOrderId }, deps), 400);
});

// ---------------------------------------------------------------- route handlers

test("routes: order creation is off unless enabled, cross-origin calls are refused, bad webhooks fail with 400", async () => {
  process.env.RAZORPAY_KEY_ID = "rzp_live_ROUTETEST";
  process.env.RAZORPAY_KEY_SECRET = "route_test_secret";
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
  delete process.env.RAZORPAY_PAYMENTS_ENABLED;
  const { POST: createRoute } = await import("@/app/api/payments/razorpay/order/route");
  const { POST: verifyRoute } = await import("@/app/api/payments/razorpay/verify/route");
  const { POST: webhookRoute } = await import("@/app/api/payments/razorpay/webhook/route");

  const req = (url: string, body: unknown, headers: Record<string, string> = {}) =>
    new NextRequest(url, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { "content-type": "application/json", ...headers } });

  const disabled = await createRoute(req("http://localhost:3000/api/payments/razorpay/order", {}, { origin: "http://localhost:3000" }));
  assert.equal(disabled.status, 403);
  assert.equal((await disabled.json()).code, "disabled");

  process.env.RAZORPAY_PAYMENTS_ENABLED = "true";
  const crossSite = await createRoute(req("http://localhost:3000/api/payments/razorpay/order", {}, { origin: "https://evil.example" }));
  assert.equal(crossSite.status, 403);
  const noOrigin = await verifyRoute(req("http://localhost:3000/api/payments/razorpay/verify", {}));
  assert.equal(noOrigin.status, 403);
  const invalidInput = await createRoute(req("http://localhost:3000/api/payments/razorpay/order", { items: [] }, { origin: "http://localhost:3000" }));
  assert.equal(invalidInput.status, 400);

  const badHook = await webhookRoute(req("http://localhost:3000/api/payments/razorpay/webhook", '{"event":"order.paid"}', { "x-razorpay-signature": "0".repeat(64) }));
  assert.equal(badHook.status, 400);
  const ignored = '{"event":"refund.processed","payload":{}}';
  const okHook = await webhookRoute(req("http://localhost:3000/api/payments/razorpay/webhook", ignored, { "x-razorpay-signature": signBody(ignored) }));
  assert.equal(okHook.status, 200);
  delete process.env.RAZORPAY_PAYMENTS_ENABLED;
});

// ---------------------------------------------------------------- no unpaid order path

test("the unpaid order-request (Cash on Delivery / WhatsApp) flow no longer exists", async () => {
  const order = (await import("@/lib/order")) as Record<string, unknown>;
  for (const removed of ["saveOrderRequest", "loadOrderRequest", "orderMessage", "orderWhatsappHref", "orderEmailHref", "getOrderRequestSnapshot"]) {
    assert.equal(order[removed], undefined, `${removed} removed`);
  }
  // Shared validation is still available to the checkout form.
  assert.equal((order.isValidIndianMobile as (v: string) => boolean)("98765 43210"), true);
  assert.equal((order.isValidPincode as (v: string) => boolean)("518001"), true);
  assert.ok((order.indianStates as string[]).includes("Andhra Pradesh"));
});
