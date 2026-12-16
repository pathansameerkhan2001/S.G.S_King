"use client";

import { BadgeCheck, Printer } from "lucide-react";
import Image from "next/image";

import { business } from "@/content/contact";
import { assets } from "@/content/site";
import { formatPrice } from "@/lib/format";
import type { OnlineOrderView } from "@/lib/payments/types";

const METHOD_LABELS: Record<string, string> = {
  upi: "UPI",
  card: "Credit / Debit Card",
  netbanking: "Net Banking",
  wallet: "Wallet",
  emi: "EMI",
  cardless_emi: "Cardless EMI",
  paylater: "Pay Later",
  bank_transfer: "Bank Transfer",
};

export const paymentMethodLabel = (method?: string) =>
  (method && METHOD_LABELS[method.toLowerCase()]) || "Online Payment";

/** Receipt number derived from the order id (one receipt per paid order). */
export const receiptNumber = (orderId: string) => orderId.replace(/^SGS-/, "SGS-RCPT-");

export function formatReceiptDate(iso?: string) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

const BUSINESS_PHONE = `+91 ${business.whatsapp}`;

/**
 * Branded payment receipt, shown on the confirmation page only for orders the
 * server has verified as paid. Print / "Save as PDF" prints just this receipt
 * on an A4 page (see `.print-receipt` in globals.css).
 */
export function PaymentReceipt({ order }: { order: OnlineOrderView }) {
  const discount = order.totals.discount ?? 0;
  const itemCount = order.items.reduce((n, i) => n + i.quantity, 0);
  // Savings against MRP (informational: the item prices above are already the reduced prices).
  const savings = order.items.reduce((n, i) => n + (i.mrp && i.unitPrice && i.mrp > i.unitPrice ? (i.mrp - i.unitPrice) * i.quantity : 0), 0);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h2 className="font-display text-[1.4rem] font-bold text-burgundy">Payment Receipt</h2>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-burgundy px-5 font-display text-[1.05rem] font-semibold text-ivory shadow-soft hover:bg-maroon-light"
        >
          <Printer aria-hidden="true" className="size-4" />
          Print / Save as PDF
        </button>
      </div>

      <article
        aria-label={`Payment receipt ${receiptNumber(order.orderId)}`}
        className="print-receipt overflow-hidden rounded-2xl border border-gold/40 bg-white text-ink shadow-[0_18px_44px_-30px_rgba(53,23,15,0.6)]"
      >
        {/* Brand band */}
        <div className="h-1.5 bg-gradient-to-r from-burgundy via-gold to-burgundy" />

        <header className="flex flex-col gap-6 border-b border-gold/35 px-5 py-6 md:flex-row md:items-start md:justify-between sm:px-8 print:flex-row print:items-start print:justify-between">
          <div className="flex items-start gap-4">
            <Image src={assets.logo.src} width={88} height={88} alt={assets.logo.alt} className="size-[72px] shrink-0 rounded-full object-contain sm:size-[88px]" />
            <div>
              <p className="font-display text-[1.6rem] font-bold leading-tight text-burgundy sm:text-[1.8rem]">{business.name}</p>
              <p className="mt-0.5 font-display text-[0.95rem] italic text-gold-deep">Premium Dry Fruits, Sweets &amp; Traditional Foods</p>
              <address className="mt-2 font-sans text-[0.78rem] not-italic leading-relaxed text-umber">
                <span className="whitespace-nowrap">{business.addressLines[0]}</span> <span className="whitespace-nowrap">{business.addressLines[1]}</span>
                <br />
                <span className="whitespace-nowrap">{business.addressLines[2]}</span>
                <br />
                Phone / WhatsApp: <span className="whitespace-nowrap">{BUSINESS_PHONE}</span> · Email: {business.email}
              </address>
              <p className="mt-1 font-sans text-[0.72rem] text-umber/90">Our Origin: {business.origin.replace(/\.$/, "")}</p>
            </div>
          </div>
          <div className="shrink-0 md:text-right print:text-right">
            <p className="font-display text-[1.5rem] font-bold uppercase tracking-[0.14em] text-burgundy">Receipt</p>
            <span className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-[#2f7a3d]/40 bg-[#e7f4ea] px-3 py-1 font-sans text-xs font-bold uppercase tracking-wider text-[#2f7a3d]">
              <BadgeCheck aria-hidden="true" className="size-3.5" />
              Paid
            </span>
            <dl className="mt-3 grid grid-cols-[auto_auto] justify-start gap-x-3 gap-y-0.5 font-sans text-[0.78rem] md:justify-end print:justify-end">
              <dt className="text-umber">Receipt No.</dt>
              <dd className="whitespace-nowrap font-mono font-semibold">{receiptNumber(order.orderId)}</dd>
              <dt className="text-umber">Order ID</dt>
              <dd className="whitespace-nowrap font-mono font-semibold">{order.orderId}</dd>
              <dt className="text-umber">Date (IST)</dt>
              <dd className="whitespace-nowrap font-semibold">{formatReceiptDate(order.paidAt ?? order.createdAt)}</dd>
            </dl>
          </div>
        </header>

        <div className="grid gap-6 border-b border-gold/35 px-5 py-6 sm:grid-cols-2 sm:px-8">
          <section aria-labelledby="receipt-billed-to">
            <h3 id="receipt-billed-to" className="font-sans text-[0.7rem] font-bold uppercase tracking-[0.16em] text-gold-deep">
              Billed &amp; Delivered To
            </h3>
            <p className="mt-2 font-display text-[1.15rem] font-semibold">{order.customer?.name ?? order.customerFirstName}</p>
            <p className="mt-1 font-sans text-[0.82rem] leading-relaxed text-ink/85">
              {order.customer?.phone && (
                <>
                  Mobile: +91 {order.customer.phone}
                  <br />
                </>
              )}
              {order.customer?.email && (
                <>
                  Email: {order.customer.email}
                  <br />
                </>
              )}
              {order.shippingAddress}
            </p>
          </section>
          <section aria-labelledby="receipt-payment">
            <h3 id="receipt-payment" className="font-sans text-[0.7rem] font-bold uppercase tracking-[0.16em] text-gold-deep">
              Payment Details
            </h3>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-sans text-[0.82rem]">
              <dt className="text-umber">Status</dt>
              <dd className="font-semibold text-[#2f7a3d]">Paid · Verified</dd>
              <dt className="text-umber">Method</dt>
              <dd className="font-semibold">{paymentMethodLabel(order.paymentMethod)} (Razorpay)</dd>
              <dt className="text-umber">Payment ID</dt>
              <dd className="break-all font-mono">{order.razorpayPaymentId ?? "—"}</dd>
              <dt className="text-umber">Razorpay Order</dt>
              <dd className="break-all font-mono">{order.razorpayOrderId || "—"}</dd>
              <dt className="text-umber">Amount Paid</dt>
              <dd className="font-semibold">{formatPrice(order.totals.total)}</dd>
            </dl>
          </section>
        </div>

        <div className="px-5 py-6 sm:px-8">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse font-sans text-[0.84rem]">
              <caption className="sr-only">Items purchased</caption>
              <thead>
                <tr className="bg-burgundy text-left text-ivory">
                  <th scope="col" className="rounded-l-lg px-2 py-2.5 font-semibold sm:px-3">#</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Item</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">Qty</th>
                  <th scope="col" className="hidden px-3 py-2.5 text-right font-semibold sm:table-cell print:table-cell">Unit Price</th>
                  <th scope="col" className="rounded-r-lg px-3 py-2.5 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((i, n) => (
                  <tr key={`${i.name}-${i.variant}-${n}`} className="border-b border-gold/25 align-top">
                    <td className="px-2 py-2.5 text-umber sm:px-3">{n + 1}</td>
                    <td className="px-3 py-2.5">
                      <span className="font-semibold">{i.name}</span>
                      {i.variant && <span className="block text-[0.75rem] text-umber">{i.variant}</span>}
                      <span className="block text-[0.75rem] text-umber sm:hidden print:hidden">@ {formatPrice(i.unitPrice ?? i.lineTotal / i.quantity)} each</span>
                    </td>
                    <td className="px-3 py-2.5 text-right">{i.quantity}</td>
                    <td className="hidden px-3 py-2.5 text-right sm:table-cell print:table-cell">{formatPrice(i.unitPrice ?? i.lineTotal / i.quantity)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold">{formatPrice(i.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 flex justify-end">
            <dl className="w-full max-w-xs space-y-1.5 font-sans text-[0.86rem]">
              <div className="flex justify-between">
                <dt className="text-umber">
                  Subtotal ({itemCount} {itemCount === 1 ? "item" : "items"})
                </dt>
                <dd className="font-semibold">{formatPrice(order.totals.subtotal)}</dd>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-[#2f7a3d]">
                  <dt>Discount</dt>
                  <dd className="font-semibold">−{formatPrice(discount)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-umber">Delivery</dt>
                <dd className="font-semibold">{order.totals.delivery === 0 ? "Free" : formatPrice(order.totals.delivery)}</dd>
              </div>
              <div className="mt-2 flex items-baseline justify-between rounded-lg bg-gold-pale/70 px-3 py-2.5">
                <dt className="font-display text-[1.1rem] font-bold">Total Paid</dt>
                <dd className="font-display text-[1.45rem] font-bold text-burgundy">{formatPrice(order.totals.total)}</dd>
              </div>
              {savings > 0 && (
                <p className="pt-1 text-right font-sans text-[0.78rem] font-semibold text-[#2f7a3d]">You saved {formatPrice(savings)} on MRP</p>
              )}
            </dl>
          </div>
        </div>

        <footer className="border-t border-gold/35 bg-[#fffbf3] px-5 py-5 text-center sm:px-8">
          <p className="font-display text-[1.1rem] font-semibold text-burgundy">Thank you for shopping with {business.name}!</p>
          <p className="mt-1 font-sans text-[0.75rem] leading-relaxed text-umber">
            For any questions about this order, contact us at {BUSINESS_PHONE} (Phone / WhatsApp) or {business.email}, quoting Order ID{" "}
            <span className="whitespace-nowrap">{order.orderId}</span>.
          </p>
          <p className="mt-2 font-sans text-[0.68rem] text-umber/80">This is a computer-generated receipt and does not require a signature.</p>
        </footer>
        <div className="h-1.5 bg-gradient-to-r from-burgundy via-gold to-burgundy" />
      </article>
    </div>
  );
}
