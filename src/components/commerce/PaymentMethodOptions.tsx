import { Banknote, CreditCard, Info } from "lucide-react";

import type { CheckoutDetails } from "@/lib/order";

type Method = CheckoutDetails["paymentMethod"];

const optionClass =
  "flex cursor-pointer items-start gap-3 rounded-xl border border-gold/45 p-4 has-[:checked]:border-burgundy has-[:checked]:bg-gold-pale/50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-gold";

/**
 * Checkout payment choices. `onlinePayment` comes from the server
 * (RAZORPAY_PAYMENTS_ENABLED + credentials): when false only Cash on
 * Delivery is offered and nothing about online payment is shown.
 */
export function PaymentMethodOptions({
  onlinePayment,
  value,
  onChange,
}: {
  onlinePayment: boolean;
  value: Method;
  onChange: (method: Method) => void;
}) {
  return (
    <div className="mt-2 grid gap-3">
      <label className={optionClass}>
        <input type="radio" name="paymentMethod" value="cod" checked={value === "cod"} onChange={() => onChange("cod")} className="mt-1 size-4 accent-[#650a16]" />
        <Banknote aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gold-deep" />
        <span>
          <span className="block font-display text-[1.1rem] font-semibold text-ink">Cash on Delivery</span>
          <span className="block font-sans text-xs text-umber">Availability for your PIN code will be confirmed with your order.</span>
        </span>
      </label>
      {onlinePayment && (
        <label className={optionClass}>
          <input type="radio" name="paymentMethod" value="online" checked={value === "online"} onChange={() => onChange("online")} className="mt-1 size-4 accent-[#650a16]" />
          <CreditCard aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gold-deep" />
          <span>
            <span className="block font-display text-[1.1rem] font-semibold text-ink">Online Payment (UPI / Cards)</span>
            <span className="block font-sans text-xs text-umber">UPI, credit &amp; debit cards, net banking and wallets. Secured by Razorpay.</span>
          </span>
        </label>
      )}
    </div>
  );
}

/** Explains how a Cash on Delivery checkout completes (shown when COD is selected). */
export function CodNotice({ onlinePayment }: { onlinePayment: boolean }) {
  return (
    <p className="mb-3 flex gap-2 rounded-xl bg-gold-pale/60 p-3 font-sans text-xs leading-relaxed text-ink">
      <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-gold-deep" />
      {onlinePayment
        ? "Cash on Delivery: submitting creates an order request you send to us on WhatsApp or email to confirm. You pay when your order is delivered."
        : "Submitting creates an order request you can send to us on WhatsApp or email to confirm. You pay in cash when your order is delivered; no payment is taken on this website."}
    </p>
  );
}
