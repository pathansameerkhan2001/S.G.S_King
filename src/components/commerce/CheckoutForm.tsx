"use client";

import { AlertCircle, ArrowLeft, Banknote, CreditCard, Info, Loader2, Lock, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";

import { InputField, SelectField } from "@/components/ui/FormField";
import { commerce } from "@/content/commerce";
import { useCart, type CartSummary, type ResolvedLine } from "@/lib/cart/store";
import { formatPrice } from "@/lib/format";
import {
  indianStates,
  isValidEmail,
  isValidIndianMobile,
  isValidPincode,
  saveOrderRequest,
  type CheckoutDetails,
} from "@/lib/order";
import {
  createOnlineOrderRequest,
  loadRazorpayCheckout,
  openRazorpayCheckout,
  PaymentRequestError,
  saveOnlineOrder,
  verifyPaymentRequest,
  type RazorpaySuccess,
  type StoredOnlineOrder,
} from "@/lib/payments/client";
import type { CreateOnlineOrderResponse } from "@/lib/payments/types";

import { LineThumb } from "./LineThumb";
import { OrderSummary } from "./OrderSummary";

const initial: CheckoutDetails = {
  fullName: "",
  phone: "",
  email: "",
  house: "",
  street: "",
  area: "",
  city: "",
  state: "",
  pincode: "",
  landmark: "",
  addressType: "home",
  paymentMethod: "cod",
};

type Errors = Partial<Record<keyof CheckoutDetails, string>>;

/** Online payment session: reused for retries while the cart and details are unchanged. */
type PaySession = CreateOnlineOrderResponse & { fingerprint: string };
type PayPhase =
  | { kind: "idle" }
  | { kind: "creating" }
  | { kind: "review"; session: PaySession }
  | { kind: "paying"; session: PaySession }
  | { kind: "verifying"; session: PaySession }
  | { kind: "failed"; session: PaySession; message: string }
  | { kind: "cancelled"; session: PaySession }
  | { kind: "error"; message: string };

/** Only ids and quantities are sent: the server looks up every price itself. */
function onlinePayload(d: CheckoutDetails, resolved: ResolvedLine[], summary: CartSummary) {
  return {
    customer: { fullName: d.fullName, phone: d.phone, email: d.email },
    shipping: { house: d.house, street: d.street, area: d.area, city: d.city, state: d.state, pincode: d.pincode, landmark: d.landmark, addressType: d.addressType },
    items: resolved.map((r) => ({ itemKey: r.item.key, variantId: r.variant.id, quantity: r.line.quantity })),
    expectedTotal: summary.total,
  };
}

/** Maps server field paths (e.g. "customer.fullName") onto form fields. */
function serverFieldErrors(fieldErrors?: Record<string, string>): Errors {
  const out: Errors = {};
  for (const [path, message] of Object.entries(fieldErrors ?? {})) {
    const key = path.split(".").pop() as keyof CheckoutDetails;
    if (key in initial && !out[key]) out[key] = message;
  }
  return out;
}

function validate(d: CheckoutDetails, onlinePayment: boolean): Errors {
  const e: Errors = {};
  if (d.fullName.trim().length < 2) e.fullName = "Please enter your full name.";
  if (!isValidIndianMobile(d.phone)) e.phone = "Enter a valid 10-digit Indian mobile number.";
  if (d.email.trim() && !isValidEmail(d.email)) e.email = "Enter a valid email address, or leave it blank.";
  if (!d.house.trim()) e.house = "Please enter your house / flat number.";
  if (!d.street.trim()) e.street = "Please enter your street.";
  if (!d.area.trim()) e.area = "Please enter your area / locality.";
  if (!d.city.trim()) e.city = "Please enter your city.";
  if (!d.state) e.state = "Please choose your state.";
  if (!isValidPincode(d.pincode)) e.pincode = "Enter a valid 6-digit PIN code.";
  if (d.paymentMethod === "online" && !onlinePayment) e.paymentMethod = "Online payment is not available yet.";
  return e;
}

export function CheckoutForm({ onlinePayment = false }: { onlinePayment?: boolean }) {
  const router = useRouter();
  const { resolved, summary } = useCart();
  const [details, setDetails] = useState<CheckoutDetails>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [submitted, setSubmitted] = useState(false);
  const [phase, setPhase] = useState<PayPhase>({ kind: "idle" });
  const creating = useRef(false);
  const errorSummaryRef = useRef<HTMLDivElement>(null);

  const busy = phase.kind === "creating" || phase.kind === "paying" || phase.kind === "verifying";
  const isOnline = details.paymentMethod === "online";

  const set = <K extends keyof CheckoutDetails>(key: K, value: CheckoutDetails[K]) => {
    if (busy) return;
    const next = { ...details, [key]: value };
    setDetails(next);
    if (submitted) setErrors(validate(next, onlinePayment));
  };

  const finish = (record: StoredOnlineOrder) => {
    saveOnlineOrder(record);
    router.push("/order-confirmation");
  };

  const verify = async (session: PaySession, response: RazorpaySuccess) => {
    setPhase({ kind: "verifying", session });
    try {
      const res = await verifyPaymentRequest(session.orderId, response);
      if (res.state === "failed") {
        setPhase({ kind: "failed", session, message: "Your payment was not completed. Please try again." });
        return;
      }
      finish({ orderId: session.orderId, razorpayOrderId: session.razorpayOrderId, state: res.state, order: res.order, message: res.message });
    } catch (e) {
      if (e instanceof PaymentRequestError && e.code === "invalid_signature") {
        setPhase({ kind: "failed", session, message: e.message });
        return;
      }
      // Network/server hiccup after paying: the confirmation page re-checks with the server.
      finish({ orderId: session.orderId, razorpayOrderId: session.razorpayOrderId, state: "pending" });
    }
  };

  const openCheckout = async (session: PaySession) => {
    setPhase({ kind: "paying", session });
    try {
      await loadRazorpayCheckout();
    } catch {
      setPhase({ kind: "failed", session, message: "We couldn't load the secure payment window. Check your connection and try again." });
      return;
    }
    let failure: string | null = null;
    let succeeded = false;
    try {
      openRazorpayCheckout(session, {
        onSuccess: (r) => {
          succeeded = true;
          void verify(session, r);
        },
        onFailure: (r) => {
          failure = r.error?.description || "Your payment could not be completed.";
        },
        onDismiss: () => {
          if (succeeded) return;
          setPhase(failure ? { kind: "failed", session, message: failure } : { kind: "cancelled", session });
        },
      });
    } catch {
      setPhase({ kind: "failed", session, message: "We couldn't open the secure payment window. Please try again." });
    }
  };

  const startOnlinePayment = async () => {
    if (creating.current || busy) return;
    const payload = onlinePayload(details, resolved, summary);
    const fingerprint = JSON.stringify({ ...payload, expectedTotal: undefined });
    // Retry / confirm: reuse the same Razorpay order when nothing changed.
    if ("session" in phase && phase.session.fingerprint === fingerprint) {
      await openCheckout(phase.session);
      return;
    }
    creating.current = true;
    setPhase({ kind: "creating" });
    try {
      const res = await createOnlineOrderRequest(payload);
      const session: PaySession = { ...res, fingerprint };
      if (res.priceChanged) setPhase({ kind: "review", session });
      else await openCheckout(session);
    } catch (e) {
      const err = e instanceof PaymentRequestError ? e : new PaymentRequestError("Something went wrong. Please try again.", 0);
      const fieldErrs = serverFieldErrors(err.fieldErrors);
      if (Object.keys(fieldErrs).length > 0) {
        setErrors(fieldErrs);
        requestAnimationFrame(() => errorSummaryRef.current?.focus());
      }
      setPhase({ kind: "error", message: err.message });
    } finally {
      creating.current = false;
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    const found = validate(details, onlinePayment);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      requestAnimationFrame(() => errorSummaryRef.current?.focus());
      return;
    }
    if (isOnline) {
      void startOnlinePayment();
      return;
    }
    saveOrderRequest(details, resolved, summary);
    router.push("/order-success");
  };

  const payTotal = "session" in phase ? phase.session.totals.total : summary.total;

  if (resolved.length === 0) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-dashed border-gold/50 bg-ivory/80 px-6 py-12 text-center">
        <h2 className="font-display text-[1.7rem] font-bold text-burgundy">Your cart is empty</h2>
        <p className="mt-2 font-sans text-sm text-umber">Add some products before checking out.</p>
        <Link href="/shop" className="mt-6 inline-flex h-12 items-center rounded-xl bg-burgundy px-7 font-display text-[1.1rem] font-semibold text-ivory">
          Go to Shop
        </Link>
      </div>
    );
  }

  const errorList = Object.entries(errors);
  const field = (key: keyof CheckoutDetails) => ({
    value: details[key] as string,
    onChange: (e: { target: { value: string } }) => set(key, e.target.value as never),
    error: errors[key],
  });

  return (
    <form noValidate onSubmit={onSubmit} className="grid gap-8 lg:grid-cols-[1fr_400px] lg:items-start">
      <div className="space-y-6">
        {errorList.length > 0 && (
          <div ref={errorSummaryRef} tabIndex={-1} role="alert" className="rounded-2xl border border-burgundy/40 bg-[#fff5f5] p-4 focus:outline-none">
            <p className="font-display text-[1.15rem] font-bold text-burgundy">Please fix {errorList.length} {errorList.length === 1 ? "field" : "fields"}:</p>
            <ul className="mt-1 list-disc pl-5 font-sans text-sm text-ink">
              {errorList.map(([key, message]) => (
                <li key={key}>
                  <a href={`#${key}`} className="underline underline-offset-2">
                    {message}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        <fieldset disabled={busy} className="rounded-2xl border border-gold/30 bg-ivory p-5 sm:p-6 disabled:opacity-80">
          <legend className="px-1 font-display text-[1.4rem] font-bold text-burgundy">Customer details</legend>
          <div className="mt-2 grid gap-4 sm:grid-cols-2">
            <InputField id="fullName" label="Full name" required autoComplete="name" className="sm:col-span-2" {...field("fullName")} />
            <InputField id="phone" label="Mobile number" required type="tel" inputMode="tel" autoComplete="tel" hint="10-digit Indian mobile number" {...field("phone")} />
            <InputField id="email" label="Email" type="email" autoComplete="email" {...field("email")} />
          </div>
        </fieldset>

        <fieldset disabled={busy} className="rounded-2xl border border-gold/30 bg-ivory p-5 sm:p-6 disabled:opacity-80">
          <legend className="px-1 font-display text-[1.4rem] font-bold text-burgundy">Delivery address</legend>
          <div className="mt-2 grid gap-4 sm:grid-cols-2">
            <InputField id="house" label="House / Flat no." required autoComplete="address-line1" {...field("house")} />
            <InputField id="street" label="Street" required autoComplete="address-line2" {...field("street")} />
            <InputField id="area" label="Area / Locality" required {...field("area")} />
            <InputField id="city" label="City" required autoComplete="address-level2" {...field("city")} />
            <SelectField id="state" label="State" required options={indianStates} autoComplete="address-level1" {...field("state")} />
            <InputField id="pincode" label="PIN code" required inputMode="numeric" maxLength={6} autoComplete="postal-code" {...field("pincode")} />
            <InputField id="landmark" label="Landmark" className="sm:col-span-2" {...field("landmark")} />
          </div>
          <div role="radiogroup" aria-label="Address type" className="mt-4 flex flex-wrap gap-2">
            {(["home", "work", "other"] as const).map((t) => (
              <label key={t} className="cursor-pointer rounded-full border border-gold/50 px-4 py-2 font-sans text-sm font-semibold capitalize text-umber has-[:checked]:border-burgundy has-[:checked]:bg-burgundy has-[:checked]:text-ivory has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-gold">
                <input type="radio" name="addressType" value={t} checked={details.addressType === t} onChange={() => set("addressType", t)} className="sr-only" />
                {t}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset disabled={busy} className="rounded-2xl border border-gold/30 bg-ivory p-5 sm:p-6 disabled:opacity-80">
          <legend className="px-1 font-display text-[1.4rem] font-bold text-burgundy">Payment method</legend>
          <div className="mt-2 grid gap-3">
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gold/45 p-4 has-[:checked]:border-burgundy has-[:checked]:bg-gold-pale/50">
              <input type="radio" name="paymentMethod" checked={details.paymentMethod === "cod"} onChange={() => set("paymentMethod", "cod")} className="mt-1 size-4 accent-[#650a16]" />
              <Banknote aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gold-deep" />
              <span>
                <span className="block font-display text-[1.1rem] font-semibold text-ink">Cash on Delivery</span>
                <span className="block font-sans text-xs text-umber">Availability for your PIN code will be confirmed with your order.</span>
              </span>
            </label>
            {onlinePayment ? (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gold/45 p-4 has-[:checked]:border-burgundy has-[:checked]:bg-gold-pale/50">
                <input type="radio" name="paymentMethod" checked={details.paymentMethod === "online"} onChange={() => set("paymentMethod", "online")} className="mt-1 size-4 accent-[#650a16]" />
                <CreditCard aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gold-deep" />
                <span>
                  <span className="block font-display text-[1.1rem] font-semibold text-ink">Pay Online</span>
                  <span className="block font-sans text-xs text-umber">UPI, cards, net banking and wallets, secured by Razorpay.</span>
                </span>
              </label>
            ) : (
              <p className="flex items-center gap-2 font-sans text-xs text-umber">
                <CreditCard aria-hidden="true" className="size-4 shrink-0 text-gold-deep" />
                Online payment (UPI / cards) will be added once our payment gateway is connected.
              </p>
            )}
          </div>
        </fieldset>

        <Link href="/cart" className="inline-flex min-h-11 items-center gap-2 font-display text-[1.08rem] font-semibold text-burgundy hover:underline">
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to cart
        </Link>
      </div>

      <div className="space-y-4 lg:sticky lg:top-28">
        <section aria-labelledby="checkout-items" className="rounded-2xl border border-gold/30 bg-ivory p-5">
          <h2 id="checkout-items" className="font-display text-[1.3rem] font-bold text-burgundy">
            Your items
          </h2>
          <ul className="mt-3 space-y-3">
            {resolved.map((r) => (
              <li key={r.id} className="flex items-center gap-3">
                <LineThumb item={r.item} size="size-14" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-[1.02rem] font-semibold text-ink">{r.item.name}</p>
                  <p className="font-sans text-xs text-umber">
                    {r.variant.label} × {r.line.quantity}
                  </p>
                </div>
                <p className="font-sans text-sm font-semibold">{formatPrice(r.lineTotal)}</p>
              </li>
            ))}
          </ul>
        </section>
        <OrderSummary summary={summary}>
          {!isOnline && !commerce.onlineOrderingLive && (
            <p className="mb-3 flex gap-2 rounded-xl bg-gold-pale/60 p-3 font-sans text-xs leading-relaxed text-ink">
              <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-gold-deep" />
              Online ordering is being set up. Submitting creates an order request you can send to us on WhatsApp or email to
              confirm. No payment is taken on this website.
            </p>
          )}
          {isOnline && <PaymentStatus phase={phase} />}
          <button
            type="submit"
            disabled={busy}
            aria-disabled={busy}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-burgundy font-display text-[1.15rem] font-semibold text-ivory shadow-soft hover:bg-maroon-light disabled:cursor-wait disabled:opacity-75"
          >
            {busy ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <Lock aria-hidden="true" className="size-4" />}
            {!isOnline
              ? "Review Order Request"
              : busy
                ? phase.kind === "verifying"
                  ? "Verifying payment…"
                  : "Processing…"
                : phase.kind === "failed" || phase.kind === "cancelled"
                  ? `Retry Payment · ${formatPrice(payTotal)}`
                  : `Pay ${formatPrice(payTotal)} Securely`}
          </button>
          {isOnline && (
            <p className="mt-2 flex items-center justify-center gap-1.5 font-sans text-[0.72rem] text-umber">
              <ShieldCheck aria-hidden="true" className="size-3.5 text-gold-deep" />
              Your order is confirmed only after we verify the payment.
            </p>
          )}
        </OrderSummary>
      </div>
    </form>
  );
}

/** Live region describing the online payment state (announced to screen readers). */
function PaymentStatus({ phase }: { phase: PayPhase }) {
  const box = "mb-3 flex gap-2 rounded-xl p-3 font-sans text-xs leading-relaxed";
  let content: ReactNode = null;
  switch (phase.kind) {
    case "creating":
      content = (
        <p className={`${box} bg-gold-pale/60 text-ink`}>
          <Loader2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 animate-spin text-gold-deep" />
          Checking prices and preparing your secure payment…
        </p>
      );
      break;
    case "paying":
      content = (
        <p className={`${box} bg-gold-pale/60 text-ink`}>
          <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-gold-deep" />
          Complete your payment in the Razorpay window. Order {phase.session.orderId}.
        </p>
      );
      break;
    case "verifying":
      content = (
        <p className={`${box} bg-gold-pale/60 text-ink`}>
          <Loader2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 animate-spin text-gold-deep" />
          Verifying your payment. Please don&rsquo;t close or refresh this page.
        </p>
      );
      break;
    case "review": {
      const t = phase.session.totals;
      content = (
        <div className={`${box} border border-gold/50 bg-gold-pale/60 text-ink`}>
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-gold-deep" />
          <div>
            <p className="font-semibold">Please review the final amount before paying.</p>
            <p>
              Items {formatPrice(t.subtotal)} + delivery {t.delivery === 0 ? "free" : formatPrice(t.delivery)} = <strong>{formatPrice(t.total)}</strong>
            </p>
          </div>
        </div>
      );
      break;
    }
    case "failed":
      content = (
        <div className={`${box} border border-burgundy/40 bg-[#fff5f5] text-ink`}>
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-burgundy" />
          <div>
            <p className="font-semibold text-burgundy">Payment not completed</p>
            <p>{phase.message} If money was deducted, it will be confirmed or refunded automatically by your bank.</p>
          </div>
        </div>
      );
      break;
    case "cancelled":
      content = (
        <p className={`${box} bg-gold-pale/60 text-ink`}>
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-gold-deep" />
          Payment cancelled. No money was taken. You can try again or choose Cash on Delivery.
        </p>
      );
      break;
    case "error":
      content = (
        <p className={`${box} border border-burgundy/40 bg-[#fff5f5] text-ink`}>
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-burgundy" />
          {phase.message}
        </p>
      );
      break;
  }
  return (
    <div role="status" aria-live="polite">
      {content}
    </div>
  );
}
