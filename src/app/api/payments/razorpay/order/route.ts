import type { NextRequest } from "next/server";

import type { PaymentApiError } from "@/lib/payments/types";
import { isOnlinePaymentEnabled } from "@/lib/server/env";
import { createOnlineOrder } from "@/lib/server/payments/checkout-service";
import { getPaymentDeps } from "@/lib/server/payments/deps";
import { errorResponse, isSameOriginRequest, json, readJson } from "@/lib/server/payments/http";

/**
 * POST /api/payments/razorpay/order
 * Validates and prices the cart on the server, creates the Razorpay order and
 * stores the pending order. Returns only the public key id, never the secret.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return json<PaymentApiError>({ error: "Forbidden" }, 403);
  if (!isOnlinePaymentEnabled()) {
    return json<PaymentApiError>({ error: "Online payment is not available right now. Please choose Cash on Delivery.", code: "disabled" }, 403);
  }
  const body = await readJson(request);
  if (body === undefined) return json<PaymentApiError>({ error: "Invalid request." }, 400);
  try {
    return json(await createOnlineOrder(body, getPaymentDeps()), 201);
  } catch (e) {
    return errorResponse(e, "create order");
  }
}
