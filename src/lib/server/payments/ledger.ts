import "server-only";

import { isSettledPayment } from "@/lib/admin/payment-rules";
import type { Order, OrderEventSource, OrderTimelineEntry, PaymentAttempt, PaymentRefund } from "@/lib/admin/schemas";

import type { RazorpayPayment, RazorpayRefund } from "./razorpay";

/**
 * Pure payment-ledger transitions. Input is gateway data that the server has
 * already authenticated (fetched from the Razorpay API, or a webhook whose
 * signature was verified). Each function returns the next order, or null when
 * nothing changes. The timeline is append-only and an attempt's status never
 * moves backwards, so delayed or replayed events can't undo newer state.
 */

export const SYSTEM = "system";
const MAX_ATTEMPTS = 50;
const MAX_REFUNDS = 50;

export type GatewayContext = {
  source: Extract<OrderEventSource, "checkout" | "webhook" | "reconcile">;
  at: string;
  /** x-razorpay-event-id of a webhook delivery (idempotency key). */
  eventId?: string;
  /** Webhook event name, e.g. payment.captured. */
  eventName?: string;
};

const ATTEMPT_RANK: Record<PaymentAttempt["status"], number> = { created: 0, failed: 1, authorized: 2, captured: 3, refunded: 4 };

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export const failureReasonOf = (p: Pick<RazorpayPayment, "error_code" | "error_reason" | "error_description">) =>
  [p.error_code, p.error_reason].filter(Boolean).join(" / ").slice(0, 120) || "failed";

const sourceLabel = (ctx: GatewayContext) =>
  ctx.source === "webhook" ? "Razorpay webhook" : ctx.source === "reconcile" ? "Razorpay API reconciliation" : "checkout signature + Razorpay API";

export const hasEventId = (order: Order, eventId: string) => (order.timeline ?? []).some((t) => t.eventId === eventId);
const hasNote = (order: Order, note: string) => (order.timeline ?? []).some((t) => t.note === note);

/** Adds or advances the attempt for this Razorpay payment. Never regresses a status. */
export function upsertAttempt(attempts: PaymentAttempt[], payment: RazorpayPayment, at: string): { attempts: PaymentAttempt[]; changed: boolean; previous?: PaymentAttempt } {
  const previous = attempts.find((a) => a.paymentId === payment.id);
  const status = payment.status;
  const errorFields =
    status === "failed"
      ? {
          ...(payment.error_code ? { errorCode: payment.error_code.slice(0, 60) } : {}),
          ...(payment.error_reason ? { errorReason: payment.error_reason.slice(0, 120) } : {}),
        }
      : {};
  const method = payment.method?.slice(0, 20);
  if (!previous) {
    const created: PaymentAttempt = { paymentId: payment.id, status, ...(method ? { method } : {}), amountPaise: payment.amount, ...errorFields, firstSeenAt: at, updatedAt: at };
    return { attempts: [...attempts, created].slice(-MAX_ATTEMPTS), changed: true };
  }
  const advance = ATTEMPT_RANK[status] > ATTEMPT_RANK[previous.status];
  const fillMethod = !previous.method && !!method;
  if (!advance && !fillMethod) return { attempts, changed: false, previous };
  const next: PaymentAttempt = {
    ...previous,
    ...(advance ? { status, ...errorFields } : {}),
    ...(method && !previous.method ? { method } : {}),
    updatedAt: at,
  };
  return { attempts: attempts.map((a) => (a.paymentId === payment.id ? next : a)), changed: true, previous };
}

/** Applies a Razorpay payment entity (API-fetched or from a verified webhook) to the order. */
export function applyGatewayPayment(order: Order, payment: RazorpayPayment, ctx: GatewayContext): Order | null {
  if (ctx.eventId && hasEventId(order, ctx.eventId)) return null; // duplicate webhook delivery

  const p = order.payment;
  const { attempts, changed: attemptChanged, previous } = upsertAttempt(p.attempts ?? [], payment, ctx.at);
  let nextPayment: Order["payment"] = { ...p, attempts };
  let nextStatus = order.status;
  const events: OrderTimelineEntry[] = [];
  const ev = (e: Omit<OrderTimelineEntry, "at" | "by" | "source">) => events.push({ at: ctx.at, by: SYSTEM, source: ctx.source, ...e });

  const amountOk = payment.amount === p.amountPaise && payment.currency === "INR";
  const methodNote = payment.method ? ` via ${payment.method}` : "";

  if ((payment.status === "captured" || payment.status === "authorized") && !amountOk) {
    const note = `Payment ${payment.id} amount/currency does not match the order. Manual review required; not marked paid.`;
    if (!hasNote(order, note)) ev({ type: "amount_mismatch", ref: payment.id, note });
  } else if (payment.status === "captured") {
    if (!isSettledPayment(p.status)) {
      const confirm = order.status === "pending";
      nextStatus = confirm ? "confirmed" : order.status;
      nextPayment = {
        ...nextPayment,
        status: "paid",
        razorpayPaymentId: payment.id,
        reference: payment.id,
        paidAt: ctx.at,
        ...(payment.method ? { razorpayMethod: payment.method.slice(0, 20) } : {}),
        failureReason: undefined,
      };
      ev({
        type: "payment_captured",
        payment: "paid",
        ...(confirm ? { status: "confirmed" as const } : {}),
        ref: payment.id,
        note: `Payment ${payment.id} captured${methodNote} (${rupees(payment.amount)}).${order.status === "cancelled" ? " The order is cancelled: a refund may be required." : ""}`,
      });
      ev({ type: "payment_verified", ref: payment.id, note: `Payment ${payment.id} verified (${sourceLabel(ctx)}).` });
    }
  } else if (payment.status === "authorized") {
    if (p.status === "pending" || p.status === "failed" || p.status === "cancelled") {
      nextPayment = { ...nextPayment, status: "authorized", razorpayPaymentId: payment.id, failureReason: undefined };
      ev({ type: "payment_authorized", payment: "authorized", ref: payment.id, note: `Payment ${payment.id} authorized${methodNote}; awaiting capture.` });
    }
  } else if (payment.status === "failed") {
    const newlyFailed = attemptChanged && previous?.status !== "failed";
    if (newlyFailed) {
      const reason = failureReasonOf(payment);
      if (p.status === "pending" || p.status === "failed" || p.status === "cancelled") {
        nextPayment = { ...nextPayment, status: "failed", razorpayPaymentId: payment.id, failureReason: reason };
        ev({ type: "payment_failed", payment: "failed", ref: payment.id, reason, note: `Payment attempt ${payment.id} failed${methodNote}. Customer may retry.` });
      } else {
        // Another attempt is already authorized/paid: keep that state, but keep the failed attempt on record.
        ev({ type: "payment_failed", ref: payment.id, reason, note: `Payment attempt ${payment.id} failed (order payment remains ${p.status}).` });
      }
    }
  }

  // Refunds visible on the payment entity (reconciliation, or payment.* webhooks after a refund).
  const refunded = payment.amount_refunded ?? (payment.status === "refunded" ? payment.amount : 0);
  if (refunded > (nextPayment.refundedPaise ?? 0) && nextPayment.razorpayPaymentId === payment.id) {
    const full = refunded >= (p.amountPaise ?? payment.amount);
    const wasAuthorizedOnly = nextPayment.status === "authorized";
    nextPayment = { ...nextPayment, refundedPaise: refunded, ...(full ? { status: "refunded" as const } : {}) };
    ev({
      type: "refund_completed",
      ...(full ? { payment: "refunded" as const } : {}),
      ref: payment.id,
      note: wasAuthorizedOnly
        ? `Authorized payment ${payment.id} was not captured and was refunded by Razorpay (${rupees(refunded)}).`
        : `${full ? "Full" : "Partial"} refund of ${rupees(refunded)} on payment ${payment.id} reported by Razorpay.`,
    });
  }

  // Webhook receipts are logged once per Razorpay event id. A replay without an id that changes
  // nothing is not written at all (no audit noise, no extra writes).
  if (ctx.source === "webhook" && (ctx.eventId || events.length > 0 || attemptChanged)) {
    events.push({
      at: ctx.at,
      by: SYSTEM,
      source: "webhook",
      type: "webhook_processed",
      ref: payment.id,
      ...(ctx.eventId ? { eventId: ctx.eventId } : {}),
      note: `Webhook ${ctx.eventName ?? "event"} for ${payment.id} processed${events.length === 0 ? ": no change (already up to date)" : ""}.`,
    });
  }

  if (events.length === 0 && !attemptChanged) return null;
  return { ...order, status: nextStatus, payment: nextPayment, timeline: [...(order.timeline ?? []), ...events] };
}

/** Applies a refund entity from a verified refund.* webhook. */
export function applyRefundEvent(order: Order, refund: RazorpayRefund, payment: RazorpayPayment | undefined, ctx: GatewayContext): Order | null {
  if (ctx.eventId && hasEventId(order, ctx.eventId)) return null;
  const p = order.payment;
  if (refund.payment_id !== p.razorpayPaymentId && !(p.attempts ?? []).some((a) => a.paymentId === refund.payment_id)) return null;

  const status: PaymentRefund["status"] = refund.status === "processed" ? "processed" : refund.status === "failed" ? "failed" : "pending";
  const refunds = [...(p.refunds ?? [])];
  const idx = refunds.findIndex((r) => r.refundId === refund.id);
  const rank = { pending: 0, failed: 1, processed: 2 } as const;
  const prev = idx >= 0 ? refunds[idx] : undefined;
  const refundChanged = !prev || rank[status] > rank[prev.status];
  if (refundChanged) {
    const entry: PaymentRefund = { refundId: refund.id, amountPaise: refund.amount, status, updatedAt: ctx.at };
    if (idx >= 0) refunds[idx] = entry;
    else refunds.push(entry);
  }

  let nextPayment: Order["payment"] = { ...p, refunds: refunds.slice(-MAX_REFUNDS) };
  const events: OrderTimelineEntry[] = [];
  const ev = (e: Omit<OrderTimelineEntry, "at" | "by" | "source">) => events.push({ at: ctx.at, by: SYSTEM, source: ctx.source, ...e });

  if (refundChanged) {
    if (status === "pending") {
      if (p.status === "paid") nextPayment = { ...nextPayment, status: "refund_pending" };
      ev({ type: "refund_initiated", ...(p.status === "paid" ? { payment: "refund_pending" as const } : {}), ref: refund.id, note: `Refund ${refund.id} of ${rupees(refund.amount)} initiated.` });
    } else if (status === "processed") {
      const processedTotal = refunds.filter((r) => r.status === "processed").reduce((n, r) => n + r.amountPaise, 0);
      const total = Math.max(payment?.amount_refunded ?? 0, processedTotal, p.refundedPaise ?? 0);
      const full = total >= (p.amountPaise ?? Infinity);
      const stillPending = refunds.some((r) => r.status === "pending");
      const nextStatus = full ? "refunded" : stillPending ? "refund_pending" : isSettledPayment(p.status) ? "paid" : p.status;
      nextPayment = { ...nextPayment, refundedPaise: total, status: nextStatus };
      ev({
        type: "refund_completed",
        ...(nextStatus !== p.status ? { payment: nextStatus } : {}),
        ref: refund.id,
        note: `Refund ${refund.id} of ${rupees(refund.amount)} processed${full ? " (fully refunded)" : ` (partial: ${rupees(total)} refunded in total)`}.`,
      });
    } else {
      const stillPending = refunds.some((r) => r.status === "pending");
      const nextStatus = p.status === "refund_pending" && !stillPending ? "paid" : p.status;
      nextPayment = { ...nextPayment, status: nextStatus };
      ev({ type: "refund_failed", ...(nextStatus !== p.status ? { payment: nextStatus } : {}), ref: refund.id, note: `Refund ${refund.id} of ${rupees(refund.amount)} failed.` });
    }
  }

  events.push({
    at: ctx.at,
    by: SYSTEM,
    source: "webhook",
    type: "webhook_processed",
    ref: refund.id,
    ...(ctx.eventId ? { eventId: ctx.eventId } : {}),
    note: `Webhook ${ctx.eventName ?? "refund event"} for ${refund.id} processed${refundChanged ? "" : ": no change (already up to date)"}.`,
  });
  return { ...order, payment: nextPayment, timeline: [...(order.timeline ?? []), ...events] };
}
