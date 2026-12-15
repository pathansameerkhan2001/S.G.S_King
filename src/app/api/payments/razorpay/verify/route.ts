import type { NextRequest } from "next/server";

import type { PaymentApiError } from "@/lib/payments/types";
import { confirmOnlinePayment } from "@/lib/server/payments/checkout-service";
import { getPaymentDeps } from "@/lib/server/payments/deps";
import { errorResponse, isSameOriginRequest, json, readJson } from "@/lib/server/payments/http";

/**
 * POST /api/payments/razorpay/verify
 * Checkout success callback. The HMAC signature is verified and the payment
 * is re-read from the Razorpay API before the order is marked paid.
 * Safe to call repeatedly (idempotent).
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return json<PaymentApiError>({ error: "Forbidden" }, 403);
  const body = await readJson(request);
  if (body === undefined) return json<PaymentApiError>({ error: "Invalid request." }, 400);
  try {
    return json(await confirmOnlinePayment(body, getPaymentDeps()));
  } catch (e) {
    return errorResponse(e, "verify payment");
  }
}
