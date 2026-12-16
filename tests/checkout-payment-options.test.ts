import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import React, { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { PaymentMethodOptions } from "@/components/commerce/PaymentMethodOptions";
import { PaymentReceipt, paymentMethodLabel, receiptNumber } from "@/components/commerce/PaymentReceipt";
import type { OnlineOrderView } from "@/lib/payments/types";

/** Checkout payment section in both RAZORPAY_PAYMENTS_ENABLED states, and the receipt. No payment or network call. */
globalThis.fetch = (async () => {
  throw new Error("network disabled in tests");
}) as typeof fetch;

const OUTDATED = /will be added once our payment gateway is connected|Online ordering is being set up/i;
const COD = /Cash on Delivery|\bCOD\b|pay (in cash )?when your order is delivered/i;
const render = (onlinePayment: boolean) => renderToStaticMarkup(React.createElement(PaymentMethodOptions, { onlinePayment }));
const radios = (html: string) => html.match(/<input[^>]*type="radio"[^>]*>/g) ?? [];

test("enabled: online payment (Razorpay) is the only method, listing UPI, cards, net banking and more", () => {
  const html = render(true);
  assert.match(html, /Pay Online Securely/);
  for (const m of ["UPI", "Credit Cards", "Debit Cards", "Net Banking", "Wallets"]) assert.ok(html.includes(m), `${m} listed`);
  assert.match(html, /Razorpay/);
  assert.equal(radios(html).length, 0, "no payment-method choice to make");
  assert.doesNotMatch(html, COD);
  assert.doesNotMatch(html, OUTDATED);
});

test("disabled: checkout is paused with no unpaid alternative offered", () => {
  const html = render(false);
  assert.match(html, /Online payment is temporarily unavailable/);
  assert.equal(radios(html).length, 0);
  assert.doesNotMatch(html, COD);
  assert.doesNotMatch(html, /WhatsApp|order request/i);
});

const paidOrder: OnlineOrderView = {
  orderId: "SGS-20261216-ABC123DEF0",
  razorpayOrderId: "order_TEST000001",
  razorpayPaymentId: "pay_TEST000001",
  paymentState: "paid",
  createdAt: "2026-12-16T05:00:00.000Z",
  paidAt: "2026-12-16T05:01:30.000Z",
  paymentMethod: "upi",
  customerFirstName: "Asha",
  customer: { name: "Asha Rao", phone: "9876543210", email: "asha@example.com" },
  items: [
    { name: "Mango Pickle", variant: "250 g", quantity: 2, unitPrice: 180, mrp: 200, lineTotal: 360 },
    { name: "Festive Box", variant: "Box", quantity: 1, unitPrice: 999.5, lineTotal: 999.5 },
  ],
  totals: { subtotal: 1359.5, discount: 0, delivery: 0, total: 1359.5 },
  shippingAddress: "12, MG Road, Kothapet, Kurnool, Andhra Pradesh - 518001",
};

test("payment receipt shows business, customer, payment and item details", () => {
  const html = renderToStaticMarkup(React.createElement(PaymentReceipt, { order: paidOrder }));
  for (const part of [
    "S.G.S King Foods",
    "sgskingfoods@gmail.com",
    "+91 9010608410",
    "9/583-2, Beside Sangam Marriage Hall,",
    "Malika Complex, Jagadam Palli,",
    "/images/brand/sgs-king-logo.png",
    "SGS-RCPT-20261216-ABC123DEF0",
    "SGS-20261216-ABC123DEF0",
    "pay_TEST000001",
    "order_TEST000001",
    "Asha Rao",
    "+91 9876543210",
    "asha@example.com",
    "Kurnool, Andhra Pradesh - 518001",
    "Mango Pickle",
    "Festive Box",
    "Total Paid",
    "Print / Save as PDF",
    "print-receipt",
  ]) {
    assert.ok(html.includes(part), `receipt contains ${part}`);
  }
  assert.match(html, /UPI \(Razorpay\)/);
  assert.match(html, /16 Dec 2026, 10:31 am/, "payment time shown in IST");
  assert.match(html, /You saved ₹40 on MRP/);
  assert.ok(html.includes("Kadapa – 516 001, Andhra Pradesh, India."));
  assert.ok(html.includes("Our Origin: Kadapa, Rayalaseema, Andhra Pradesh"));
  assert.doesNotMatch(html, /Discount/, "no discount row when there is no discount");
  assert.doesNotMatch(html, COD);
});

test("receipt helpers", () => {
  assert.equal(receiptNumber("SGS-20261216-ABCDEF0123"), "SGS-RCPT-20261216-ABCDEF0123");
  assert.equal(paymentMethodLabel("netbanking"), "Net Banking");
  assert.equal(paymentMethodLabel("card"), "Credit / Debit Card");
  assert.equal(paymentMethodLabel(undefined), "Online Payment");
  const withDiscount = renderToStaticMarkup(React.createElement(PaymentReceipt, { order: { ...paidOrder, totals: { ...paidOrder.totals, discount: 50 } } }));
  assert.match(withDiscount, /Discount/);
});

test("RAZORPAY_PAYMENTS_ENABLED controls the flag strictly and needs credentials", async () => {
  const { isOnlinePaymentEnabled } = await import("@/lib/server/env");
  const saved = { ...process.env };
  const setEnv = (enabled: string | undefined, keys: boolean) => {
    if (enabled === undefined) delete process.env.RAZORPAY_PAYMENTS_ENABLED;
    else process.env.RAZORPAY_PAYMENTS_ENABLED = enabled;
    if (keys) {
      process.env.RAZORPAY_KEY_ID = "rzp_live_FLAGTEST";
      process.env.RAZORPAY_KEY_SECRET = "flag_test_secret";
    } else {
      delete process.env.RAZORPAY_KEY_ID;
      delete process.env.RAZORPAY_KEY_SECRET;
    }
  };
  try {
    for (const [enabled, keys, expected] of [
      [undefined, true, false],
      ["false", true, false],
      ["", true, false],
      ["1", true, false],
      ["TRUE", true, false],
      ["true", false, false],
      ["true", true, true],
    ] as const) {
      setEnv(enabled, keys);
      assert.equal(isOnlinePaymentEnabled(), expected, `enabled=${String(enabled)} keys=${keys}`);
    }
  } finally {
    for (const k of ["RAZORPAY_PAYMENTS_ENABLED", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"]) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});

function findElement(node: ReactNode, match: (el: ReactElement) => boolean): ReactElement | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, match);
      if (found) return found;
    }
    return undefined;
  }
  if (!isValidElement(node)) return undefined;
  if (match(node)) return node;
  return findElement((node.props as { children?: ReactNode }).children, match);
}

test("the checkout page passes the server flag to the form in both states", async () => {
  const { default: CheckoutPage } = await import("@/app/(store)/checkout/page");
  const { CheckoutForm } = await import("@/components/commerce/CheckoutForm");
  const saved = { ...process.env };
  try {
    process.env.RAZORPAY_KEY_ID = "rzp_live_PAGETEST";
    process.env.RAZORPAY_KEY_SECRET = "page_test_secret";
    for (const [flag, expected] of [["false", false], ["true", true]] as const) {
      process.env.RAZORPAY_PAYMENTS_ENABLED = flag;
      const form = findElement(CheckoutPage() as ReactNode, (el) => el.type === CheckoutForm);
      assert.ok(form, "CheckoutForm rendered by the checkout page");
      assert.equal((form.props as { onlinePayment: boolean }).onlinePayment, expected);
    }
  } finally {
    for (const k of ["RAZORPAY_PAYMENTS_ENABLED", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"]) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});

test("checkout keeps all customer, address and summary sections; outdated and COD text is gone", () => {
  const form = readFileSync(path.resolve(import.meta.dirname, "../src/components/commerce/CheckoutForm.tsx"), "utf8");
  for (const id of ["fullName", "phone", "email", "house", "street", "area", "city", "state", "pincode", "landmark", "addressType"]) {
    assert.match(form, new RegExp(`id="${id}"|name="${id}"`), `field ${id} present`);
  }
  for (const part of ["<OrderSummary", "Your items", "<LineThumb", "<PaymentMethodOptions", "Back to cart"]) assert.ok(form.includes(part), `${part} present`);
  // Savings (discounts) and delivery lines live in the shared summary component.
  const summary = readFileSync(path.resolve(import.meta.dirname, "../src/components/commerce/OrderSummary.tsx"), "utf8");
  assert.match(summary, /You save/);
  assert.match(summary, /Delivery/);

  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = path.join(dir, f);
      return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
    });
  const offenders = walk(path.resolve(import.meta.dirname, "../src")).filter((f) => OUTDATED.test(readFileSync(f, "utf8")));
  assert.deepEqual(offenders, []);

  // No Cash on Delivery or unpaid WhatsApp order path anywhere in the storefront or payment code.
  const storefront = [
    ...walk(path.resolve(import.meta.dirname, "../src/app/(store)")),
    ...walk(path.resolve(import.meta.dirname, "../src/components/commerce")),
    ...walk(path.resolve(import.meta.dirname, "../src/lib/payments")),
    ...walk(path.resolve(import.meta.dirname, "../src/lib/server/payments")),
    ...walk(path.resolve(import.meta.dirname, "../src/app/api/payments")),
    path.resolve(import.meta.dirname, "../src/lib/order.ts"),
  ].filter((f) => COD.test(readFileSync(f, "utf8")) || /orderWhatsappHref|saveOrderRequest/.test(readFileSync(f, "utf8")));
  assert.deepEqual(storefront, []);
});
