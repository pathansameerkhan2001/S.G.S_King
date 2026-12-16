import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Minimal Razorpay REST client (Orders + Payments) and signature checks.
 * Uses fetch directly: no SDK dependency. The key secret is only ever used
 * in the Authorization header and in HMAC computations on this server.
 */

const API_BASE = "https://api.razorpay.com/v1";

export type RazorpayOrder = {
  id: string;
  entity: "order";
  amount: number;
  amount_paid?: number;
  currency: string;
  receipt?: string;
  status: "created" | "attempted" | "paid";
  notes?: Record<string, string> | [];
};

export type RazorpayPayment = {
  id: string;
  entity: "payment";
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  order_id: string | null;
  method?: string;
  captured?: boolean;
  error_code?: string | null;
  error_description?: string | null;
  error_reason?: string | null;
  /** Cumulative refunded amount in paise. */
  amount_refunded?: number;
  refund_status?: "partial" | "full" | null;
  /** Unix seconds. */
  created_at?: number;
  notes?: Record<string, string> | [];
};

export type RazorpayRefund = {
  id: string;
  entity: "refund";
  payment_id: string;
  amount: number;
  currency?: string;
  status: "pending" | "processed" | "failed";
};

export type CreateOrderParams = {
  amount: number;
  currency: "INR";
  receipt: string;
  notes?: Record<string, string>;
};

export type RazorpayApi = {
  keyId: string;
  createOrder(params: CreateOrderParams): Promise<RazorpayOrder>;
  fetchPayment(paymentId: string): Promise<RazorpayPayment>;
  fetchOrderPayments(razorpayOrderId: string): Promise<RazorpayPayment[]>;
  /** Used to map refund webhooks (which carry no order entity) back to a store order via `receipt`. */
  fetchOrder?(razorpayOrderId: string): Promise<RazorpayOrder>;
};

/** Razorpay API failure. Carries only Razorpay's public error code/description, never credentials. */
export class RazorpayApiError extends Error {
  constructor(
    public status: number,
    public code?: string,
    description?: string,
  ) {
    super(`Razorpay API error ${status}${code ? ` (${code})` : ""}${description ? `: ${description}` : ""}`);
    this.name = "RazorpayApiError";
  }
}

export function createRazorpayApi(cfg: { keyId: string; keySecret: string }, fetchImpl: typeof fetch = fetch): RazorpayApi {
  const authorization = `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64")}`;

  async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const res = await fetchImpl(`${API_BASE}${path}`, {
      method,
      headers: { Authorization: authorization, "Content-Type": "application/json", Accept: "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => null)) as (T & { error?: { code?: string; description?: string } }) | null;
    if (!res.ok || !json) throw new RazorpayApiError(res.status, json?.error?.code, json?.error?.description);
    return json;
  }

  const id = (value: string, prefix: string) => {
    if (!new RegExp(`^${prefix}_[A-Za-z0-9]{6,40}$`).test(value)) throw new RazorpayApiError(400, "BAD_REQUEST_ERROR", "Invalid id");
    return value;
  };

  return {
    keyId: cfg.keyId,
    createOrder: (params) => call<RazorpayOrder>("POST", "/orders", params),
    fetchPayment: async (paymentId) => call<RazorpayPayment>("GET", `/payments/${id(paymentId, "pay")}`),
    fetchOrderPayments: async (orderId) =>
      (await call<{ items: RazorpayPayment[] }>("GET", `/orders/${id(orderId, "order")}/payments`)).items ?? [],
    fetchOrder: async (orderId) => call<RazorpayOrder>("GET", `/orders/${id(orderId, "order")}`),
  };
}

// ---------------------------------------------------------------- signatures

const hexEqual = (expectedHex: string, receivedHex: string) => {
  if (!/^[a-f0-9]{64}$/i.test(receivedHex)) return false;
  const a = Buffer.from(expectedHex, "hex");
  const b = Buffer.from(receivedHex.toLowerCase(), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * Checkout success callback: signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret).
 * Proves Razorpay issued this payment for this order; compared in constant time.
 */
export function verifyPaymentSignature(
  params: { razorpayOrderId: string; razorpayPaymentId: string; signature: string },
  keySecret: string,
): boolean {
  if (!keySecret || !params.razorpayOrderId || !params.razorpayPaymentId || !params.signature) return false;
  const expected = createHmac("sha256", keySecret).update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`).digest("hex");
  return hexEqual(expected, params.signature);
}

/** Webhook: X-Razorpay-Signature = HMAC_SHA256(raw request body, webhook_secret). */
export function verifyWebhookSignature(rawBody: string, signature: string | null, webhookSecret: string | undefined): boolean {
  if (!webhookSecret || !signature) return false;
  const expected = createHmac("sha256", webhookSecret).update(rawBody, "utf8").digest("hex");
  return hexEqual(expected, signature);
}
