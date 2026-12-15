import type { NextRequest } from "next/server";

import { getOnlinePaymentStatus } from "@/lib/server/payments/checkout-service";
import { getPaymentDeps } from "@/lib/server/payments/deps";
import { errorResponse, json } from "@/lib/server/payments/http";

/**
 * GET /api/payments/razorpay/status?orderId=SGS-…&razorpayOrderId=order_…
 * Both ids are required (together they act as the lookup capability).
 * If the order is not yet paid, reconciles against the Razorpay API.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  try {
    return json(
      await getOnlinePaymentStatus({ orderId: params.get("orderId") ?? "", razorpayOrderId: params.get("razorpayOrderId") ?? "" }, getPaymentDeps()),
    );
  } catch (e) {
    return errorResponse(e, "payment status");
  }
}
