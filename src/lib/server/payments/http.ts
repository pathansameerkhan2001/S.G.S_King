import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import type { PaymentApiError } from "@/lib/payments/types";
import { ConfigError } from "@/lib/server/env";

import { PaymentServiceError } from "./checkout-service";
import { RazorpayApiError } from "./razorpay";

const MAX_BODY_BYTES = 32 * 1024;
const noStore = { "Cache-Control": "no-store" };

export const json = <T>(body: T, status = 200) => NextResponse.json(body, { status, headers: noStore });

/** Browser-facing endpoints accept only same-origin requests (blocks cross-site form/fetch abuse). */
export function isSameOriginRequest(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const allowed = new Set([request.nextUrl.origin]);
  for (const v of [process.env.APP_BASE_URL, process.env.NEXT_PUBLIC_SITE_URL]) {
    try {
      if (v) allowed.add(new URL(v).origin);
    } catch {
      // ignore malformed config
    }
  }
  return allowed.has(origin);
}

/** Reads the raw body with a size cap (needed raw for webhook signatures). */
export async function readBody(request: NextRequest): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return null;
  const text = await request.text();
  return Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES ? null : text;
}

export async function readJson(request: NextRequest): Promise<unknown | undefined> {
  const raw = await readBody(request);
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** Maps errors to safe customer messages. Internal details are logged by name only. */
export function errorResponse(e: unknown, context: string) {
  if (e instanceof PaymentServiceError) {
    return json<PaymentApiError>({ error: e.message, code: e.code, ...(e.fieldErrors ? { fieldErrors: e.fieldErrors } : {}) }, e.status);
  }
  if (e instanceof ConfigError) {
    console.error(`[payments] ${context}: missing configuration`, e.missing);
    return json<PaymentApiError>({ error: "Online payment is not available right now. Please choose Cash on Delivery or try later.", code: "unavailable" }, 503);
  }
  if (e instanceof RazorpayApiError) {
    console.error(`[payments] ${context}: Razorpay API ${e.status}${e.code ? ` ${e.code}` : ""}`);
    return json<PaymentApiError>({ error: "The payment gateway is not responding. Please try again in a moment.", code: "gateway_error" }, 502);
  }
  console.error(`[payments] ${context}: ${(e as Error)?.name ?? "error"}`);
  return json<PaymentApiError>({ error: "Something went wrong. Please try again.", code: "server_error" }, 503);
}
