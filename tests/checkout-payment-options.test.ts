import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import React, { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CodNotice, PaymentMethodOptions } from "@/components/commerce/PaymentMethodOptions";

/** Checkout payment options in both RAZORPAY_PAYMENTS_ENABLED states. No payment or network call. */
globalThis.fetch = (async () => {
  throw new Error("network disabled in tests");
}) as typeof fetch;

const OUTDATED = /will be added once our payment gateway is connected|Online ordering is being set up/i;
const render = (onlinePayment: boolean, value: "cod" | "online" = "cod") =>
  renderToStaticMarkup(React.createElement(PaymentMethodOptions, { onlinePayment, value, onChange: () => {} }));
const radios = (html: string) => html.match(/<input[^>]*type="radio"[^>]*>/g) ?? [];

test("disabled: checkout offers Cash on Delivery only, with no online-payment or gateway wording", () => {
  const html = render(false);
  assert.match(html, /Cash on Delivery/);
  assert.equal(radios(html).length, 1);
  const [codRadio] = radios(html);
  assert.ok(codRadio);
  assert.match(codRadio, /value="cod"/);
  assert.match(codRadio, /checked/);
  assert.doesNotMatch(html, /Online Payment|UPI|Razorpay|value="online"/);
  assert.doesNotMatch(html, OUTDATED);

  const notice = renderToStaticMarkup(React.createElement(CodNotice, { onlinePayment: false }));
  assert.match(notice, /order request/);
  assert.match(notice, /no payment is taken on this website/);
  assert.doesNotMatch(notice, OUTDATED);
});

test("enabled: checkout offers Cash on Delivery and Online Payment (UPI / Cards), no outdated gateway text", () => {
  const html = render(true);
  assert.match(html, /Cash on Delivery/);
  assert.match(html, /Online Payment \(UPI \/ Cards\)/);
  assert.match(html, /Secured by Razorpay/);
  assert.equal(radios(html).length, 2);
  assert.doesNotMatch(html, OUTDATED);

  const online = radios(render(true, "online"));
  assert.match(online.find((r) => r.includes('value="online"'))!, /checked/);
  assert.doesNotMatch(online.find((r) => r.includes('value="cod"'))!, /checked/);

  const notice = renderToStaticMarkup(React.createElement(CodNotice, { onlinePayment: true }));
  assert.match(notice, /Cash on Delivery/);
  assert.doesNotMatch(notice, /no payment is taken on this website/);
  assert.doesNotMatch(notice, OUTDATED);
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

test("checkout keeps all customer, address and summary sections, and the outdated text is gone everywhere", () => {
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
});
