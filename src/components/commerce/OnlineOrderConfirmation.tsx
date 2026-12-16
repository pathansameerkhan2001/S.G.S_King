"use client";

import { AlertCircle, CheckCircle2, Loader2, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";

import { business, telHref } from "@/content/contact";
import { clearCart } from "@/lib/cart/store";
import { formatPrice } from "@/lib/format";
import { getOnlineOrderSnapshot, paymentStatusRequest, saveOnlineOrder } from "@/lib/payments/client";
import type { ConfirmPaymentResponse, OnlineOrderView } from "@/lib/payments/types";

import { PaymentReceipt } from "./PaymentReceipt";

const noop = () => () => undefined;
const POLL_MS = 5000;
const MAX_POLLS = 24; // ~2 minutes

/**
 * Confirmation for online (Razorpay) orders. What it shows always comes
 * from the server's verified state; while a payment is still being
 * confirmed it polls the status endpoint, which reconciles with Razorpay.
 * The payment receipt is shown only once the server reports the order paid.
 */
export function OnlineOrderConfirmation() {
  const stored = useSyncExternalStore(noop, getOnlineOrderSnapshot, () => null);
  const record = stored?.value ?? null;
  const [live, setLive] = useState<ConfirmPaymentResponse | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [round, setRound] = useState(0);

  const state = live?.state ?? record?.state;
  const order: OnlineOrderView | undefined = live?.order ?? record?.order;

  useEffect(() => {
    if (!record || record.state !== "pending") return;
    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      attempts++;
      try {
        const res = await paymentStatusRequest(record.orderId, record.razorpayOrderId);
        if (cancelled) return;
        setLive(res);
        if (res.state !== "pending") {
          saveOnlineOrder({ orderId: record.orderId, razorpayOrderId: record.razorpayOrderId, state: res.state, order: res.order });
          return;
        }
      } catch {
        // transient: keep polling
      }
      if (cancelled) return;
      if (attempts >= MAX_POLLS) setTimedOut(true);
      else timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, 1500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [record, round]);

  // The cart is cleared only once the server has confirmed the payment.
  useEffect(() => {
    if (state === "paid") clearCart();
  }, [state]);

  if (stored === null) return <p className="text-center font-sans text-umber">Loading…</p>;

  if (!record) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-dashed border-gold/50 bg-ivory/80 px-6 py-12 text-center">
        <h2 className="font-display text-[1.7rem] font-bold text-burgundy">No recent order found</h2>
        <p className="mt-2 font-sans text-sm text-umber">
          Order confirmations are shown only in the browser tab where you paid. If you paid and closed the tab, we&rsquo;ll still receive your
          order: contact us with your payment details if you need help.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/shop" className="inline-flex h-12 items-center rounded-xl bg-burgundy px-6 font-display text-[1.05rem] font-semibold text-ivory">
            Continue Shopping
          </Link>
          <Link href="/contact" className="inline-flex h-12 items-center rounded-xl border-[1.5px] border-burgundy px-6 font-display text-[1.05rem] font-semibold text-burgundy">
            Contact Us
          </Link>
        </div>
      </div>
    );
  }

  if (state === "paid" && order) {
    return (
      <div className="mx-auto max-w-4xl space-y-8">
        <section role="status" aria-live="polite" className="rounded-2xl border border-gold/40 bg-ivory p-6 text-center sm:p-8 print:hidden">
          <span className="mx-auto grid size-16 place-items-center rounded-full bg-[#e7f4ea] text-[#2f7a3d]">
            <CheckCircle2 aria-hidden="true" className="size-9" strokeWidth={1.6} />
          </span>
          <h2 className="mt-4 font-display text-[1.9rem] font-bold text-burgundy">
            Thank you{order.customerFirstName ? `, ${order.customerFirstName}` : ""}! Your order is confirmed.
          </h2>
          <p className="mx-auto mt-2 max-w-xl font-sans text-[0.95rem] leading-relaxed text-ink/85">
            We&rsquo;ve received and verified your payment of <strong>{formatPrice(order.totals.total)}</strong>. We&rsquo;ll prepare your order for
            dispatch and contact you on your mobile number with delivery updates. Your receipt is below: you can print it or save it as a PDF.
          </p>
          <p className="mt-4 font-sans text-sm text-umber">
            Order ID: <span className="font-mono font-semibold text-ink">{order.orderId}</span>
          </p>
        </section>

        <PaymentReceipt order={order} />

        <div className="print:hidden">
          <HelpCard />
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px] lg:items-start">
      <div className="space-y-6">
        <section role="status" aria-live="polite" className="rounded-2xl border border-gold/40 bg-ivory p-6 text-center sm:p-8">
          {state === "paid" ? (
            <>
              <span className="mx-auto grid size-16 place-items-center rounded-full bg-[#e7f4ea] text-[#2f7a3d]">
                <CheckCircle2 aria-hidden="true" className="size-9" strokeWidth={1.6} />
              </span>
              <h2 className="mt-4 font-display text-[1.9rem] font-bold text-burgundy">
                Thank you{order?.customerFirstName ? `, ${order.customerFirstName}` : ""}! Your order is confirmed.
              </h2>
              <p className="mx-auto mt-2 max-w-xl font-sans text-[0.95rem] leading-relaxed text-ink/85">
                We&rsquo;ve received your payment and will prepare your order for dispatch. We&rsquo;ll contact you on your mobile number with
                delivery updates.
              </p>
            </>
          ) : state === "failed" ? (
            <>
              <span className="mx-auto grid size-16 place-items-center rounded-full bg-[#fff0f0] text-burgundy">
                <AlertCircle aria-hidden="true" className="size-9" strokeWidth={1.6} />
              </span>
              <h2 className="mt-4 font-display text-[1.9rem] font-bold text-burgundy">Payment not completed</h2>
              <p className="mx-auto mt-2 max-w-xl font-sans text-[0.95rem] leading-relaxed text-ink/85">
                Your order has not been placed. Your cart is saved, so you can try again. If money was deducted, it will be refunded
                automatically by your bank.
              </p>
              <Link href="/checkout" className="mt-5 inline-flex h-12 items-center rounded-xl bg-burgundy px-7 font-display text-[1.1rem] font-semibold text-ivory">
                Return to Checkout
              </Link>
            </>
          ) : (
            <>
              <span className="mx-auto grid size-16 place-items-center rounded-full bg-gold-pale text-gold-deep">
                <Loader2 aria-hidden="true" className={`size-9 ${timedOut ? "" : "animate-spin"}`} strokeWidth={1.6} />
              </span>
              <h2 className="mt-4 font-display text-[1.9rem] font-bold text-burgundy">Confirming your payment…</h2>
              <p className="mx-auto mt-2 max-w-xl font-sans text-[0.95rem] leading-relaxed text-ink/85">
                {timedOut
                  ? "This is taking longer than usual. If money was deducted, your order will be confirmed automatically once the bank confirms the payment, or the amount will be refunded. Please keep your Order ID for reference."
                  : "Please wait a moment and keep this page open. We confirm every payment with Razorpay before placing your order."}
              </p>
              {timedOut && (
                <button
                  type="button"
                  onClick={() => {
                    setTimedOut(false);
                    setRound((n) => n + 1);
                  }}
                  className="mt-5 inline-flex h-12 items-center rounded-xl border-[1.5px] border-burgundy px-6 font-display text-[1.05rem] font-semibold text-burgundy hover:bg-gold-pale"
                >
                  Check again
                </button>
              )}
            </>
          )}
          <p className="mt-4 font-sans text-sm text-umber">
            Order ID: <span className="font-mono font-semibold text-ink">{record.orderId}</span>
            {state === "paid" && order?.razorpayPaymentId && (
              <>
                <br />
                Payment ID: <span className="font-mono text-ink">{order.razorpayPaymentId}</span>
              </>
            )}
          </p>
        </section>

        {order && (
          <>
            <section aria-labelledby="ordered-items" className="rounded-2xl border border-gold/30 bg-ivory p-5 sm:p-6">
              <h2 id="ordered-items" className="font-display text-[1.4rem] font-bold text-burgundy">
                Items
              </h2>
              <ul className="mt-3 divide-y divide-gold/20">
                {order.items.map((i) => (
                  <li key={`${i.name}-${i.variant}`} className="flex justify-between gap-4 py-2.5 font-sans text-sm">
                    <span>
                      <span className="font-semibold text-ink">{i.name}</span>{" "}
                      <span className="text-umber">
                        {i.variant && `(${i.variant}) `}× {i.quantity}
                      </span>
                    </span>
                    <span className="font-semibold">{formatPrice(i.lineTotal)}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="delivery-address" className="rounded-2xl border border-gold/30 bg-ivory p-5 sm:p-6">
              <h2 id="delivery-address" className="font-display text-[1.4rem] font-bold text-burgundy">
                Delivery address
              </h2>
              <p className="mt-2 font-sans text-sm leading-relaxed text-ink/85">{order.shippingAddress}</p>
            </section>
          </>
        )}
      </div>

      <div className="space-y-4 lg:sticky lg:top-28">
        {order && (
          <section aria-labelledby="payment-summary" className="rounded-2xl border border-gold/35 bg-ivory p-5 shadow-[0_14px_36px_-26px_rgba(53,23,15,0.55)] sm:p-6">
            <h2 id="payment-summary" className="font-display text-[1.5rem] font-bold text-burgundy">
              {state === "paid" ? "Payment Summary" : "Order Summary"}
            </h2>
            <dl className="mt-4 space-y-2.5 font-sans text-[0.92rem]">
              <div className="flex justify-between">
                <dt className="text-umber">Subtotal</dt>
                <dd className="font-semibold">{formatPrice(order.totals.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-umber">Delivery</dt>
                <dd className="font-semibold">{order.totals.delivery === 0 ? "Free" : formatPrice(order.totals.delivery)}</dd>
              </div>
              <div className="flex items-baseline justify-between border-t border-gold/30 pt-3">
                <dt className="font-display text-[1.2rem] font-bold text-ink">{state === "paid" ? "Paid" : "Total"}</dt>
                <dd className="font-display text-[1.6rem] font-bold text-burgundy">{formatPrice(order.totals.total)}</dd>
              </div>
            </dl>
          </section>
        )}
        <HelpCard />
      </div>
    </div>
  );
}

function HelpCard() {
  return (
    <section className="rounded-2xl border border-gold/30 bg-ivory p-5">
      <h2 className="font-display text-[1.3rem] font-bold text-burgundy">Need help?</h2>
      <ul className="mt-2 space-y-1 font-sans text-sm">
        <li>
          <a href={telHref(business.phones[0])} className="inline-flex min-h-10 items-center gap-2 hover:text-burgundy">
            <Phone aria-hidden="true" className="size-4 text-gold-deep" />
            {business.phones[0]}
          </a>
        </li>
        <li>
          <Link href="/contact" className="inline-flex min-h-10 items-center gap-2 hover:text-burgundy">
            <MessageCircle aria-hidden="true" className="size-4 text-gold-deep" />
            Contact support
          </Link>
        </li>
      </ul>
      <Link href="/shop" className="mt-3 flex h-11 items-center justify-center rounded-xl border-[1.5px] border-burgundy font-display font-semibold text-burgundy hover:bg-gold-pale">
        Continue Shopping
      </Link>
    </section>
  );
}
