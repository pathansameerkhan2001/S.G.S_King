import { AlertCircle, CreditCard, Landmark, Lock, ShieldCheck, Smartphone, Wallet } from "lucide-react";

/** Methods offered inside Razorpay Checkout (the customer picks one in the Razorpay window). */
const methods = [
  { label: "UPI", detail: "GPay, PhonePe, Paytm & more", Icon: Smartphone },
  { label: "Credit Cards", detail: "Visa, Mastercard, RuPay, Amex", Icon: CreditCard },
  { label: "Debit Cards", detail: "All major Indian banks", Icon: CreditCard },
  { label: "Net Banking", detail: "50+ banks", Icon: Landmark },
  { label: "Wallets & more", detail: "Wallets, EMI & Pay Later", Icon: Wallet },
] as const;

/**
 * Checkout payment section. Online payment through Razorpay is the only
 * payment method: every order is prepaid. `onlinePayment` comes from the
 * server (RAZORPAY_PAYMENTS_ENABLED + credentials); when false, checkout is
 * paused and nothing can be submitted.
 */
export function PaymentMethodOptions({ onlinePayment }: { onlinePayment: boolean }) {
  if (!onlinePayment) {
    return (
      <p role="alert" className="mt-2 flex gap-3 rounded-xl border border-burgundy/40 bg-[#fff5f5] p-4 font-sans text-sm leading-relaxed text-ink">
        <AlertCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-burgundy" />
        <span>
          <span className="block font-semibold text-burgundy">Online payment is temporarily unavailable</span>
          We&rsquo;re unable to accept orders right now. Please try again shortly, or contact us for help.
        </span>
      </p>
    );
  }

  return (
    <div className="mt-2">
      <div className="rounded-xl border-[1.5px] border-burgundy bg-gold-pale/40 p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-burgundy text-ivory">
            <Lock aria-hidden="true" className="size-5" />
          </span>
          <span>
            <span className="block font-display text-[1.15rem] font-semibold text-ink">Pay Online Securely</span>
            <span className="block font-sans text-xs leading-relaxed text-umber">
              Choose your preferred method in the secure Razorpay payment window after you click Pay.
            </span>
          </span>
        </div>
        <ul aria-label="Accepted payment methods" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {methods.map(({ label, detail, Icon }) => (
            <li key={label} className="flex items-start gap-2 rounded-lg border border-gold/40 bg-ivory px-3 py-2.5">
              <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-gold-deep" />
              <span>
                <span className="block font-sans text-[0.82rem] font-semibold text-ink">{label}</span>
                <span className="block font-sans text-[0.7rem] leading-snug text-umber">{detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-3 flex items-start gap-2 font-sans text-xs leading-relaxed text-umber">
        <ShieldCheck aria-hidden="true" className="mt-px size-4 shrink-0 text-gold-deep" />
        Payments are processed by Razorpay with bank-grade encryption. We never see or store your card or UPI details. Your order is
        placed only after your payment is successfully verified.
      </p>
    </div>
  );
}
