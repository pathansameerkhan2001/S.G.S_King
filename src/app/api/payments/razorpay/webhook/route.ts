import type { NextRequest } from "next/server";

import { handleRazorpayWebhook } from "@/lib/server/payments/checkout-service";
import { getPaymentDeps } from "@/lib/server/payments/deps";
import { errorResponse, json, readBody } from "@/lib/server/payments/http";

/**
 * POST /api/payments/razorpay/webhook
 * Server-to-server events from Razorpay. The X-Razorpay-Signature header is
 * verified against the raw body with RAZORPAY_WEBHOOK_SECRET before anything
 * is read. Handles payment.captured, order.paid, payment.authorized and
 * payment.failed; replays are harmless (idempotent).
 */
export async function POST(request: NextRequest) {
  const raw = await readBody(request);
  if (raw === null) return json({ error: "Payload too large" }, 413);
  try {
    const result = await handleRazorpayWebhook(raw, request.headers.get("x-razorpay-signature"), getPaymentDeps());
    return json(result.body, result.status);
  } catch (e) {
    return errorResponse(e, "webhook");
  }
}
