import type { Order } from "@/lib/admin/schemas";

export const statusTone = (s: Order["status"]) =>
  (({ pending: "warn", confirmed: "info", packed: "info", shipped: "info", delivered: "good", cancelled: "bad" }) as const)[s];
export const paymentTone = (s: Order["payment"]["status"]) =>
  (({ pending: "warn", authorized: "info", paid: "good", failed: "bad", refund_pending: "warn", refunded: "neutral", cancelled: "neutral" }) as const)[s] ?? "neutral";
