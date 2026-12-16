import type { NextRequest } from "next/server";

import type { PaymentApiError } from "@/lib/payments/types";
import { recordCheckoutReport } from "@/lib/server/payments/checkout-service";
import { getPaymentDeps } from "@/lib/server/payments/deps";
import { errorResponse, isSameOriginRequest, json, readJson } from "@/lib/server/payments/http";

/**
 * POST /api/payments/razorpay/report
 * The checkout reports that the Razorpay window closed without success, for the
 * order's audit trail. Never changes a payment status by itself: any reported
 * payment id is fetched from Razorpay and recorded only as Razorpay reports it.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return json<PaymentApiError>({ error: "Forbidden" }, 403);
  const body = await readJson(request);
  if (body === undefined) return json<PaymentApiError>({ error: "Invalid request." }, 400);
  try {
    return json(await recordCheckoutReport(body, getPaymentDeps()));
  } catch (e) {
    return errorResponse(e, "checkout report");
  }
}
