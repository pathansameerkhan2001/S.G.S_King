import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { NextRequest } from "next/server";

import type { Order } from "@/lib/admin/schemas";

/**
 * End-to-end webhook readiness: drives the real route handler
 * (POST /api/payments/razorpay/webhook) with an in-memory DynamoDB.
 * No AWS and no Razorpay call is made: fetch throws, and the DynamoDB
 * client's send() is replaced.
 */
const WEBHOOK_SECRET = "whsec_unit_test_only";
process.env.RAZORPAY_KEY_ID = "rzp_live_WEBHOOKTEST";
process.env.RAZORPAY_KEY_SECRET = "unit_test_key_secret";
process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
process.env.AWS_REGION = "us-east-1";
process.env.S3_ASSETS_BUCKET = "unit-test-bucket";
// Production deployment state: live checkout switched OFF. Webhooks must still work.
process.env.RAZORPAY_PAYMENTS_ENABLED = "false";

let networkCalls = 0;
globalThis.fetch = (async () => {
  networkCalls++;
  throw new Error("network disabled in tests");
}) as typeof fetch;

// ---------------------------------------------------------------- fake DynamoDB
const table = new Map<string, Order>();
let puts = 0;
let failStorage = false;

const { dynamo } = await import("@/lib/server/aws");
const client = dynamo() as unknown as { send: (cmd: unknown) => Promise<unknown> };
client.send = async (cmd: unknown) => {
  if (failStorage) throw Object.assign(new Error("ProvisionedThroughputExceeded"), { name: "ProvisionedThroughputExceededException" });
  if (cmd instanceof GetCommand) {
    const item = table.get(String(cmd.input.Key?.orderId));
    return { Item: item ? structuredClone(item) : undefined };
  }
  if (cmd instanceof PutCommand) {
    const item = cmd.input.Item as unknown as Order;
    const current = table.get(item.orderId);
    const cond = cmd.input.ConditionExpression ?? "";
    const ok = cond.includes("attribute_not_exists")
      ? !current
      : !!current && current.version === (cmd.input.ExpressionAttributeValues?.[":v"] as number);
    if (!ok) throw new ConditionalCheckFailedException({ message: "conditional check failed", $metadata: {} });
    table.set(item.orderId, structuredClone(item));
    puts++;
    return {};
  }
  throw new Error(`unexpected command ${String((cmd as object)?.constructor?.name)}`);
};

const { POST } = await import("@/app/api/payments/razorpay/webhook/route");

// ---------------------------------------------------------------- helpers
function seed(orderId: string, razorpayOrderId: string, amountPaise = 41000) {
  const at = "2026-12-15T10:00:00.000Z";
  table.set(orderId, {
    orderId,
    createdAt: at,
    updatedAt: at,
    version: 1,
    status: "pending",
    payment: { method: "online", status: "pending", gateway: "razorpay", razorpayOrderId, amountPaise, currency: "INR" },
    customer: { name: "Test Customer", phone: "9876543210" },
    shipping: { house: "1", street: "Main Rd", area: "Area", city: "Kurnool", state: "Andhra Pradesh", pincode: "518001" },
    items: [{ itemKey: "product:mango-pickle", variantId: "250g", name: "Mango Pickle", variant: "250 g", quantity: 2, unitPrice: 180, lineTotal: 360 }],
    totals: { subtotal: 360, discount: 0, delivery: 50, total: 410 },
    timeline: [{ at, status: "pending", payment: "pending", note: "Awaiting online payment (Razorpay).", by: "system" }],
  });
}

const paymentEntity = (o: { id: string; order_id: string; orderId: string; status: string; amount?: number }) => ({
  id: o.id,
  entity: "payment",
  amount: o.amount ?? 41000,
  currency: "INR",
  status: o.status,
  order_id: o.order_id,
  method: "upi",
  captured: o.status === "captured",
  error_code: o.status === "failed" ? "BAD_REQUEST_ERROR" : null,
  error_reason: o.status === "failed" ? "payment_failed" : null,
  notes: { sgs_order_id: o.orderId },
});

/** Razorpay-like event body, pretty-printed: the signature must match these exact bytes. */
function event(name: string, p: ReturnType<typeof paymentEntity>, receipt?: string) {
  return JSON.stringify(
    {
      entity: "event",
      account_id: "acc_TEST",
      event: name,
      contains: receipt ? ["payment", "order"] : ["payment"],
      payload: {
        payment: { entity: p },
        ...(receipt ? { order: { entity: { id: p.order_id, entity: "order", amount: p.amount, amount_paid: p.amount, currency: "INR", receipt, status: "paid" } } } : {}),
      },
      created_at: 1765792800,
    },
    null,
    2,
  );
}

const sign = (body: string, secret = WEBHOOK_SECRET) => createHmac("sha256", secret).update(body, "utf8").digest("hex");

async function deliver(body: string, signature: string | null = sign(body)) {
  const headers: Record<string, string> = { "content-type": "application/json", "x-razorpay-event-id": `evt_${Math.random()}` };
  if (signature !== null) headers["x-razorpay-signature"] = signature;
  const res = await POST(new NextRequest("https://www.sgskingfoods.com/api/payments/razorpay/webhook", { method: "POST", body, headers }));
  return { status: res.status, body: (await res.json()) as Record<string, unknown>, cache: res.headers.get("cache-control") };
}

const paidEntries = (o: Order) => o.timeline.filter((t) => t.payment === "paid").length;

// ---------------------------------------------------------------- tests

test("1–2, 4: signature is checked over the raw body with RAZORPAY_WEBHOOK_SECRET; bad signatures get 400 and change nothing", async () => {
  seed("SGS-20261215-SIG001", "order_SIGTEST0001");
  const body = event("payment.captured", paymentEntity({ id: "pay_SIG0000001", order_id: "order_SIGTEST0001", orderId: "SGS-20261215-SIG001", status: "captured" }));
  const before = structuredClone(table.get("SGS-20261215-SIG001"));
  const putsBefore = puts;

  assert.equal((await deliver(body, null)).status, 400); // header missing
  assert.equal((await deliver(body, sign(body, "some-other-secret"))).status, 400); // wrong secret
  assert.equal((await deliver(body, sign(body, process.env.RAZORPAY_KEY_SECRET!))).status, 400); // key secret ≠ webhook secret
  assert.equal((await deliver(JSON.stringify(JSON.parse(body)), sign(body))).status, 400); // re-serialised body ≠ raw bytes
  assert.equal((await deliver(body.replace("41000", "100"), sign(body))).status, 400); // tampered amount
  assert.equal((await deliver(body, "zz")).status, 400); // malformed

  assert.deepEqual(table.get("SGS-20261215-SIG001"), before);
  assert.equal(puts, putsBefore);

  // The exact raw (pretty-printed) bytes with a correct signature are accepted.
  const ok = await deliver(body);
  assert.equal(ok.status, 200);
  assert.equal(ok.cache, "no-store");
  assert.equal(table.get("SGS-20261215-SIG001")!.payment.status, "paid");
});

test("3, 5, 7: authorized → captured → order.paid updates the pending order once; duplicates are idempotent", async () => {
  const id = "SGS-20261215-FLOW01";
  const rzp = "order_FLOWTEST001";
  seed(id, rzp);

  // payment.authorized: payment id recorded, "authorized" (money not captured yet; order still pending).
  const authorized = event("payment.authorized", paymentEntity({ id: "pay_FLOW000001", order_id: rzp, orderId: id, status: "authorized" }));
  assert.equal((await deliver(authorized)).status, 200);
  let o = table.get(id)!;
  assert.equal(o.status, "pending");
  assert.equal(o.payment.status, "authorized");
  assert.equal(o.payment.razorpayPaymentId, "pay_FLOW000001");
  assert.equal((await deliver(authorized)).status, 200); // duplicate
  assert.equal(table.get(id)!.version, o.version);

  // payment.captured: paid + confirmed.
  const captured = event("payment.captured", paymentEntity({ id: "pay_FLOW000001", order_id: rzp, orderId: id, status: "captured" }));
  assert.equal((await deliver(captured)).status, 200);
  o = table.get(id)!;
  assert.equal(o.status, "confirmed");
  assert.equal(o.payment.status, "paid");
  assert.equal(o.payment.reference, "pay_FLOW000001");
  assert.ok(o.payment.paidAt);
  const versionAfterPaid = o.version;

  // order.paid (sent together with payment.captured) and replays: no further writes.
  const orderPaid = event("order.paid", paymentEntity({ id: "pay_FLOW000001", order_id: rzp, orderId: id, status: "captured" }), id);
  const putsBefore = puts;
  for (const body of [orderPaid, captured, orderPaid, authorized, captured]) assert.equal((await deliver(body)).status, 200);
  o = table.get(id)!;
  assert.equal(puts, putsBefore);
  assert.equal(o.version, versionAfterPaid);
  assert.equal(paidEntries(o), 1);
  assert.equal(o.status, "confirmed");
});

test("3, 7: order.paid alone (receipt only, no notes) confirms a pending order", async () => {
  const id = "SGS-20261215-ORDP01";
  seed(id, "order_ORDPAID0001");
  const p = { ...paymentEntity({ id: "pay_ORDP000001", order_id: "order_ORDPAID0001", orderId: id, status: "captured" }), notes: [] as unknown as { sgs_order_id: string } };
  assert.equal((await deliver(event("order.paid", p, id))).status, 200);
  assert.equal(table.get(id)!.payment.status, "paid");
});

test("8: failed payments never become paid orders", async () => {
  const id = "SGS-20261215-FAIL01";
  const rzp = "order_FAILTEST001";
  seed(id, rzp);

  const failed = event("payment.failed", paymentEntity({ id: "pay_FAIL000001", order_id: rzp, orderId: id, status: "failed" }));
  assert.equal((await deliver(failed)).status, 200);
  assert.equal((await deliver(failed)).status, 200); // duplicate
  let o = table.get(id)!;
  assert.equal(o.payment.status, "failed");
  assert.equal(o.status, "pending");
  assert.equal(o.timeline.filter((t) => t.payment === "failed").length, 1);

  // Mislabelled events can't promote a failed payment: the payment entity's status decides.
  for (const name of ["payment.captured", "order.paid"]) {
    const bogus = event(name, paymentEntity({ id: "pay_FAIL000001", order_id: rzp, orderId: id, status: "failed" }), name === "order.paid" ? id : undefined);
    assert.equal((await deliver(bogus)).status, 200);
  }
  // A captured payment for the wrong amount is not accepted either.
  assert.equal((await deliver(event("payment.captured", paymentEntity({ id: "pay_FAIL000002", order_id: rzp, orderId: id, status: "captured", amount: 100 })))).status, 200);
  // A captured payment for a different Razorpay order is not accepted.
  assert.equal((await deliver(event("payment.captured", paymentEntity({ id: "pay_FAIL000003", order_id: "order_OTHERORD01", orderId: id, status: "captured" })))).status, 200);

  o = table.get(id)!;
  assert.equal(o.payment.status, "failed");
  assert.equal(o.status, "pending");
  assert.equal(paidEntries(o), 0);

  // A late failure for an old attempt never downgrades a paid order.
  const paidId = "SGS-20261215-FAIL02";
  seed(paidId, "order_FAILTEST002");
  await deliver(event("payment.captured", paymentEntity({ id: "pay_GOOD000002", order_id: "order_FAILTEST002", orderId: paidId, status: "captured" })));
  await deliver(event("payment.failed", paymentEntity({ id: "pay_OLD0000002", order_id: "order_FAILTEST002", orderId: paidId, status: "failed" })));
  assert.equal(table.get(paidId)!.payment.status, "paid");
});

test("6: status codes — 200 handled/ignored, 400 bad signature or JSON, 503 unconfigured, 5xx on storage failure so Razorpay retries", async () => {
  const unrelated = JSON.stringify({ event: "refund.processed", payload: {} });
  assert.deepEqual((await deliver(unrelated)).body, { ok: true, ignored: true });

  const unknownOrder = event("payment.captured", paymentEntity({ id: "pay_UNKN000001", order_id: "order_UNKNOWN001", orderId: "SGS-20990101-NOPE01", status: "captured" }));
  const r = await deliver(unknownOrder);
  assert.equal(r.status, 200);
  assert.equal(r.body.ignored, true);

  assert.equal((await deliver("{not json")).status, 400);

  const tooBig = JSON.stringify({ event: "payment.captured", pad: "x".repeat(40_000) });
  assert.equal((await deliver(tooBig)).status, 413);

  seed("SGS-20261215-RETRY1", "order_RETRYTEST01");
  failStorage = true;
  const retry = await deliver(event("payment.captured", paymentEntity({ id: "pay_RETR000001", order_id: "order_RETRYTEST01", orderId: "SGS-20261215-RETRY1", status: "captured" })));
  failStorage = false;
  assert.ok(retry.status >= 500, `expected 5xx, got ${retry.status}`);
  assert.equal(table.get("SGS-20261215-RETRY1")!.payment.status, "pending");
  // Razorpay's retry then succeeds.
  assert.equal((await deliver(event("payment.captured", paymentEntity({ id: "pay_RETR000001", order_id: "order_RETRYTEST01", orderId: "SGS-20261215-RETRY1", status: "captured" })))).status, 200);
  assert.equal(table.get("SGS-20261215-RETRY1")!.payment.status, "paid");

  delete process.env.RAZORPAY_WEBHOOK_SECRET;
  assert.equal((await deliver(unrelated)).status, 503);
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
});

test("with RAZORPAY_PAYMENTS_ENABLED=false: checkout is closed and Pay Online hidden, but webhooks still settle orders", async () => {
  const { isOnlinePaymentEnabled } = await import("@/lib/server/env");
  const { POST: createOrder } = await import("@/app/api/payments/razorpay/order/route");
  assert.equal(process.env.RAZORPAY_PAYMENTS_ENABLED, "false");
  assert.equal(isOnlinePaymentEnabled(), false);

  const res = await createOrder(
    new NextRequest("https://www.sgskingfoods.com/api/payments/razorpay/order", {
      method: "POST",
      body: "{}",
      headers: { "content-type": "application/json", origin: "https://www.sgskingfoods.com" },
    }),
  );
  assert.equal(res.status, 403);
  assert.equal(((await res.json()) as { code: string }).code, "disabled");

  const id = "SGS-20261215-OFF001";
  seed(id, "order_OFFTEST0001");
  assert.equal((await deliver(event("payment.captured", paymentEntity({ id: "pay_OFF0000001", order_id: "order_OFFTEST0001", orderId: id, status: "captured" })))).status, 200);
  assert.equal(table.get(id)!.payment.status, "paid");
});

test("9: no Razorpay API or other network call was made", () => {
  assert.equal(networkCalls, 0);
});
