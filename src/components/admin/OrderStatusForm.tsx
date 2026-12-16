"use client";

import { RefreshCw } from "lucide-react";
import { useActionState } from "react";

import { allowedManualPaymentStatuses } from "@/lib/admin/payment-rules";
import { orderStatuses, paymentStatusLabels, type Order } from "@/lib/admin/schemas";

import { FormMessage, initialActionState, inputClass, labelClass, SubmitButton, type ActionState } from "./forms";
import { secondaryButton } from "./ui";

const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

export function OrderStatusForm({ order, action }: { order: Order; action: Action }) {
  const [state, formAction] = useActionState(action, initialActionState);
  const gateway = order.payment.gateway === "razorpay";
  const paymentOptions = allowedManualPaymentStatuses(order);
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="orderId" value={order.orderId} />
      <input type="hidden" name="version" value={order.version} />
      <FormMessage state={state} />
      <div>
        <label htmlFor="status" className={labelClass}>Order status</label>
        <select id="status" name="status" defaultValue={order.status} className={inputClass}>
          {orderStatuses.map((s) => (
            <option key={s} value={s}>{label(s)}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="paymentStatus" className={labelClass}>Payment status</label>
        <select id="paymentStatus" name="paymentStatus" defaultValue={order.payment.status} className={inputClass} aria-describedby="paymentStatus-help">
          {paymentOptions.map((s) => (
            <option key={s} value={s}>{paymentStatusLabels[s]}</option>
          ))}
        </select>
        {gateway && (
          <p id="paymentStatus-help" className="mt-1 font-sans text-xs text-umber">
            Paid and Authorized are set only by Razorpay. Record refunds issued in the Razorpay Dashboard here, or use
            “Verify with Razorpay”.
          </p>
        )}
      </div>
      {gateway ? (
        <input type="hidden" name="paymentReference" value={order.payment.reference ?? ""} />
      ) : (
        <div>
          <label htmlFor="paymentReference" className={labelClass}>Payment reference</label>
          <input id="paymentReference" name="paymentReference" defaultValue={order.payment.reference} placeholder="UPI / transaction ID" className={inputClass} />
        </div>
      )}
      <div>
        <label htmlFor="note" className={labelClass}>Timeline note</label>
        <textarea id="note" name="note" rows={2} placeholder="e.g. Shipped via courier, tracking #…" className={`${inputClass} h-auto py-2`} />
      </div>
      <SubmitButton>Update order</SubmitButton>
    </form>
  );
}

/** Reconciles the order's payments with the Razorpay API and logs the admin action. */
export function VerifyPaymentForm({ orderId, action }: { orderId: string; action: Action }) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="orderId" value={orderId} />
      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={`${secondaryButton} w-full justify-center`}>
        <RefreshCw aria-hidden="true" className={`size-4 ${pending ? "animate-spin" : ""}`} />
        {pending ? "Checking with Razorpay…" : "Verify with Razorpay"}
      </button>
      <p className="font-sans text-xs text-umber">Fetches every payment attempt for this order from Razorpay and updates the status only as Razorpay reports it.</p>
    </form>
  );
}
