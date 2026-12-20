import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { DistributorEnquiryForm } from "@/components/wholesale/DistributorEnquiryForm";
import {
  buildEnquiryMessage,
  emptyEnquiry,
  enquiryTypes,
  enquiryWhatsappHref,
  validateEnquiry,
  type DistributorEnquiry,
} from "@/lib/distributor-enquiry";

const filled: DistributorEnquiry = {
  name: "Ravi Kumar",
  business: "Sri Lakshmi Traders & Co.",
  phone: "+91 98765 43210",
  email: "ravi@example.com",
  location: "Kadapa, Andhra Pradesh",
  enquiryType: "Become a Distributor",
  message: "Need 50 kg masalas/month.\nDelivery to Proddatur? 100% cash #1",
};

test("required fields are enforced; email and message are optional", () => {
  const errors = validateEnquiry(emptyEnquiry);
  assert.deepEqual(Object.keys(errors).sort(), ["business", "enquiryType", "location", "name", "phone"]);
  assert.deepEqual(validateEnquiry({ ...filled, email: "", message: "" }), {});
  assert.deepEqual(validateEnquiry(filled), {});
});

test("invalid phone, email and enquiry type are rejected", () => {
  assert.ok(validateEnquiry({ ...filled, phone: "12345" }).phone);
  assert.ok(validateEnquiry({ ...filled, phone: "5876543210" }).phone);
  assert.equal(validateEnquiry({ ...filled, phone: "9876543210" }).phone, undefined);
  assert.ok(validateEnquiry({ ...filled, email: "not-an-email" }).email);
  assert.ok(validateEnquiry({ ...filled, enquiryType: "Something else" }).enquiryType);
  assert.ok(validateEnquiry({ ...filled, name: "   " }).name);
});

test("enquiry types match the brief", () => {
  assert.deepEqual([...enquiryTypes], ["Become a Distributor", "Wholesale Purchase", "Retail Partnership", "Bulk Order", "Other"]);
});

test("message follows the agreed template", () => {
  assert.equal(
    buildEnquiryMessage(filled),
    [
      "Hello SGS King Foods Team,",
      "",
      "I am interested in connecting with you regarding a wholesale / distribution opportunity.",
      "",
      "Name: Ravi Kumar",
      "Business Name: Sri Lakshmi Traders & Co.",
      "Contact Number: +91 98765 43210",
      "Email: ravi@example.com",
      "Location: Kadapa, Andhra Pradesh",
      "Enquiry Type: Become a Distributor",
      "",
      "Requirements:",
      "Need 50 kg masalas/month.\nDelivery to Proddatur? 100% cash #1",
      "",
      "I look forward to hearing from your team.",
      "",
      "Thank you.",
    ].join("\n"),
  );
  const minimal = buildEnquiryMessage({ ...filled, email: "", message: "  " });
  assert.ok(!minimal.includes("Email:"));
  assert.ok(!minimal.includes("Requirements:"));
});

test("WhatsApp URL targets +91 9010608410 and round-trips special characters", () => {
  const href = enquiryWhatsappHref(filled);
  const url = new URL(href);
  assert.equal(url.origin, "https://wa.me");
  assert.equal(url.pathname, "/919010608410");
  assert.equal(url.searchParams.get("text"), buildEnquiryMessage(filled));
  // Spaces, line breaks, &, #, ?, % must be percent-encoded, not raw.
  const raw = href.split("?text=")[1];
  assert.doesNotMatch(raw, /[ \n&#?]/);
  assert.match(raw, /%0A/);
  assert.match(raw, /%26/);
});

test("form renders all fields, labels and the submit button", () => {
  const html = renderToStaticMarkup(createElement(DistributorEnquiryForm));
  for (const id of ["name", "business", "phone", "email", "location", "enquiryType", "message"]) {
    assert.match(html, new RegExp(`id="enquiry-${id}"`));
  }
  assert.match(html, /Submit Enquiry via WhatsApp/);
  for (const t of enquiryTypes) assert.ok(html.includes(`>${t}</option>`), t);
  assert.equal((html.match(/required=""/g) ?? []).length, 5);
});

test("only the wholesale page swaps the catalog for the enquiry form", () => {
  const page = readFileSync(path.resolve(import.meta.dirname, "..", "src/app/(store)/categories/[slug]/page.tsx"), "utf8");
  assert.match(page, /const isWholesale = slug === WHOLESALE_CATEGORY_SLUG/);
  assert.match(page, /isWholesale \? \(\s*<section aria-labelledby="distributor-enquiry"/);
  assert.match(page, /<CatalogBrowser/);
});
