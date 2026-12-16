"use server";

import { revalidatePath } from "next/cache";

import type { ActionState } from "@/components/admin/forms";
import { fieldErrors, orderUpdateInput } from "@/lib/admin/schemas";
import { requireAdmin } from "@/lib/server/auth";
import { actionError } from "@/lib/server/load";
import { PaymentServiceError, reconcileOnlineOrder } from "@/lib/server/payments/checkout-service";
import { getPaymentDeps } from "@/lib/server/payments/deps";
import { RazorpayApiError } from "@/lib/server/payments/razorpay";
import { updateOrder } from "@/lib/server/repo/catalog";

export async function saveOrderStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireAdmin();
  const orderId = String(formData.get("orderId") ?? "");
  if (!/^[A-Za-z0-9_-]{4,60}$/.test(orderId)) return { ok: false, message: "Invalid order." };
  const parsed = orderUpdateInput.safeParse({
    status: formData.get("status"),
    paymentStatus: formData.get("paymentStatus"),
    paymentReference: formData.get("paymentReference") ?? "",
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), message: "Please fix the highlighted fields." };
  try {
    await updateOrder(orderId, parsed.data, Number(formData.get("version")), session.email ?? session.sub);
  } catch (e) {
    return actionError(e);
  }
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
  return { ok: true, message: "Order updated." };
}

/** Re-checks every payment attempt with the Razorpay API (the only way an admin can move a payment to paid). */
export async function verifyOrderWithRazorpay(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const session = await requireAdmin();
  const orderId = String(formData.get("orderId") ?? "");
  if (!/^SGS-[A-Z0-9-]{6,40}$/.test(orderId)) return { ok: false, message: "Invalid order." };
  try {
    const { before, after } = await reconcileOnlineOrder(orderId, session.email ?? session.sub, getPaymentDeps());
    revalidatePath(`/admin/orders/${orderId}`);
    revalidatePath("/admin/orders");
    return { ok: true, message: before === after ? `Verified with Razorpay: payment status unchanged (${after}).` : `Verified with Razorpay: payment ${before} → ${after}.` };
  } catch (e) {
    if (e instanceof PaymentServiceError) return { ok: false, message: e.message };
    if (e instanceof RazorpayApiError) return { ok: false, message: "Razorpay didn't respond. Please try again in a moment." };
    return actionError(e);
  }
}
