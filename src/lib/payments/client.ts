"use client";

import type { ConfirmPaymentResponse, CreateOnlineOrderResponse, OnlineOrderView, OnlinePaymentState, PaymentApiError } from "./types";

/**
 * Browser helpers for Razorpay Checkout. The browser never sees the key
 * secret and never decides whether an order is paid: it only relays the
 * Razorpay callback to the server, which verifies it.
 */

// ---------------------------------------------------------------- Checkout.js

export type RazorpaySuccess = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
export type RazorpayFailure = { error?: { code?: string; description?: string; reason?: string; metadata?: { payment_id?: string } } };

type RazorpayOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: { name?: string; email?: string; contact?: string };
  notes?: Record<string, string>;
  theme?: { color?: string };
  handler: (response: RazorpaySuccess) => void;
  modal?: { ondismiss?: () => void; confirm_close?: boolean; escape?: boolean };
};

type RazorpayInstance = { open(): void; on(event: "payment.failed", cb: (r: RazorpayFailure) => void): void };
declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
let scriptPromise: Promise<void> | null = null;

export function loadRazorpayCheckout(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"));
  if (window.Razorpay) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = CHECKOUT_SRC;
      script.async = true;
      script.onload = () => (window.Razorpay ? resolve() : reject(new Error("Razorpay unavailable")));
      script.onerror = () => {
        scriptPromise = null;
        script.remove();
        reject(new Error("Could not load Razorpay"));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

export function openRazorpayCheckout(
  session: CreateOnlineOrderResponse,
  callbacks: { onSuccess(r: RazorpaySuccess): void; onFailure(r: RazorpayFailure): void; onDismiss(): void },
) {
  if (!window.Razorpay) throw new Error("Razorpay not loaded");
  const rzp = new window.Razorpay({
    key: session.keyId,
    amount: session.amountPaise,
    currency: session.currency,
    name: "S.G.S King Foods",
    description: `Order ${session.orderId}`,
    order_id: session.razorpayOrderId,
    prefill: session.prefill,
    notes: { sgs_order_id: session.orderId },
    theme: { color: "#650a16" },
    handler: callbacks.onSuccess,
    modal: { ondismiss: callbacks.onDismiss, confirm_close: true },
  });
  rzp.on("payment.failed", callbacks.onFailure);
  rzp.open();
}

// ---------------------------------------------------------------- API

export class PaymentRequestError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = "PaymentRequestError";
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: "no-store", headers: { "Content-Type": "application/json", ...init?.headers } });
  } catch {
    throw new PaymentRequestError("Network error. Please check your connection and try again.", 0, "network");
  }
  const body = (await res.json().catch(() => null)) as (T & Partial<PaymentApiError>) | null;
  if (!res.ok || !body) {
    throw new PaymentRequestError(body?.error ?? "Something went wrong. Please try again.", res.status, body?.code, body?.fieldErrors);
  }
  return body;
}

export const createOnlineOrderRequest = (payload: unknown) =>
  request<CreateOnlineOrderResponse>("/api/payments/razorpay/order", { method: "POST", body: JSON.stringify(payload) });

export const verifyPaymentRequest = (orderId: string, r: RazorpaySuccess) =>
  request<ConfirmPaymentResponse>("/api/payments/razorpay/verify", { method: "POST", body: JSON.stringify({ orderId, ...r }) });

export const paymentStatusRequest = (orderId: string, razorpayOrderId: string) =>
  request<ConfirmPaymentResponse>(
    `/api/payments/razorpay/status?orderId=${encodeURIComponent(orderId)}&razorpayOrderId=${encodeURIComponent(razorpayOrderId)}`,
  );

/**
 * Fire-and-forget audit report when the Razorpay window closes without success.
 * The server only records it; it never changes the payment status.
 */
export function reportCheckoutOutcome(orderId: string, razorpayOrderId: string, outcome: "dismissed" | "failed", razorpayPaymentId?: string) {
  const id = razorpayPaymentId && /^pay_[A-Za-z0-9]{6,40}$/.test(razorpayPaymentId) ? razorpayPaymentId : undefined;
  void fetch("/api/payments/razorpay/report", {
    method: "POST",
    keepalive: true,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderId, razorpayOrderId, outcome, ...(id ? { razorpayPaymentId: id } : {}) }),
  }).catch(() => undefined);
}

// ---------------------------------------------------------------- hand-off to the confirmation page

export type StoredOnlineOrder = { orderId: string; razorpayOrderId: string; state: OnlinePaymentState; order?: OnlineOrderView; message?: string };

const KEY = "sgs-online-order-v1";

export function saveOnlineOrder(record: StoredOnlineOrder) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(record));
  } catch {
    // storage unavailable: the confirmation page will show a fallback with support details
  }
}

let snapshotRaw: string | null | undefined;
let snapshot: { value: StoredOnlineOrder | null } = { value: null };

/** Stable snapshot for useSyncExternalStore. */
export function getOnlineOrderSnapshot() {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(KEY);
  } catch {
    raw = null;
  }
  if (raw !== snapshotRaw) {
    snapshotRaw = raw;
    try {
      snapshot = { value: raw ? (JSON.parse(raw) as StoredOnlineOrder) : null };
    } catch {
      snapshot = { value: null };
    }
  }
  return snapshot;
}
