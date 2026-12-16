import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  CircleDollarSign,
  CreditCard,
  FileClock,
  Globe,
  Hourglass,
  PackagePlus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  UserCog,
  Webhook,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { paymentTone, statusTone } from "@/components/admin/orderTones";
import { OrderStatusForm, VerifyPaymentForm } from "@/components/admin/OrderStatusForm";
import { AdminLoading, AdminPageHeader, Badge, Card, ErrorState, formatDate, formatInr } from "@/components/admin/ui";
import { paymentStatusLabels, type OrderEventType, type OrderTimelineEntry } from "@/lib/admin/schemas";
import { requireAdmin } from "@/lib/server/auth";
import { load } from "@/lib/server/load";
import { getOrder } from "@/lib/server/repo/catalog";

import { saveOrderStatus, verifyOrderWithRazorpay } from "../actions";

export const metadata: Metadata = { title: "Order" };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const paise = (n?: number) => (typeof n === "number" ? formatInr(n / 100) : "—");

const METHOD_LABELS: Record<string, string> = { upi: "UPI", card: "Card", netbanking: "Net Banking", wallet: "Wallet", emi: "EMI", cardless_emi: "Cardless EMI", paylater: "Pay Later" };
const methodLabel = (m?: string) => (m ? (METHOD_LABELS[m] ?? cap(m)) : "—");

const EVENT_META: Record<OrderEventType, { label: string; Icon: LucideIcon; tone: string }> = {
  order_created: { label: "Order created", Icon: PackagePlus, tone: "text-gold-deep" },
  payment_initiated: { label: "Payment initiated", Icon: CreditCard, tone: "text-gold-deep" },
  payment_authorized: { label: "Payment authorized", Icon: Hourglass, tone: "text-[#2563a8]" },
  payment_captured: { label: "Payment captured", Icon: CircleDollarSign, tone: "text-[#2f7a3d]" },
  payment_failed: { label: "Payment failed", Icon: XCircle, tone: "text-burgundy" },
  payment_verified: { label: "Payment verification completed", Icon: ShieldCheck, tone: "text-[#2f7a3d]" },
  verification_failed: { label: "Verification failed", Icon: ShieldAlert, tone: "text-burgundy" },
  checkout_dismissed: { label: "Checkout closed by customer", Icon: Ban, tone: "text-umber" },
  webhook_processed: { label: "Webhook received & processed", Icon: Webhook, tone: "text-umber" },
  refund_initiated: { label: "Refund initiated", Icon: RotateCcw, tone: "text-[#a8772d]" },
  refund_completed: { label: "Refund completed", Icon: RotateCcw, tone: "text-umber" },
  refund_failed: { label: "Refund failed", Icon: AlertTriangle, tone: "text-burgundy" },
  amount_mismatch: { label: "Amount mismatch: review", Icon: AlertTriangle, tone: "text-burgundy" },
  order_status_updated: { label: "Order status updated", Icon: BadgeCheck, tone: "text-gold-deep" },
  admin_action: { label: "Admin action", Icon: UserCog, tone: "text-gold-deep" },
};
const LEGACY_EVENT = { label: "Update", Icon: FileClock, tone: "text-umber" };
const SOURCE_LABELS: Record<string, string> = {
  checkout: "Checkout",
  webhook: "Razorpay webhook",
  reconcile: "Razorpay API",
  admin: "Admin",
  system: "System",
  customer: "Customer browser",
};

function TimelineItem({ t }: { t: OrderTimelineEntry }) {
  const meta = t.type ? EVENT_META[t.type] : LEGACY_EVENT;
  const Icon = meta.Icon;
  return (
    <li className="relative pl-9">
      <span className={`absolute left-0 top-0.5 grid size-7 place-items-center rounded-full border border-gold/40 bg-ivory ${meta.tone}`}>
        <Icon aria-hidden="true" className="size-3.5" />
      </span>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <p className="font-sans text-sm font-semibold text-ink">{meta.label}</p>
        <time dateTime={t.at} className="font-sans text-xs text-umber">{formatDate(t.at)}</time>
      </div>
      <p className="font-sans text-xs text-umber">
        {[t.source && SOURCE_LABELS[t.source], t.by && t.by !== "system" && t.by !== "customer" ? t.by : null].filter(Boolean).join(" · ") || (t.by ?? "")}
      </p>
      {(t.status || t.payment) && (
        <p className="mt-1 flex flex-wrap gap-1.5">
          {t.status && <Badge tone={statusTone(t.status)}>Order → {cap(t.status)}</Badge>}
          {t.payment && <Badge tone={paymentTone(t.payment)}>Payment → {paymentStatusLabels[t.payment] ?? t.payment}</Badge>}
        </p>
      )}
      {t.note && <p className="mt-1 font-sans text-sm text-ink/90">{t.note}</p>}
      {(t.ref || t.reason) && (
        <p className="mt-0.5 font-sans text-xs text-umber">
          {t.ref && <>Ref: <span className="break-all font-mono text-ink">{t.ref}</span></>}
          {t.ref && t.reason && " · "}
          {t.reason && <>Reason: {t.reason}</>}
        </p>
      )}
    </li>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params;
  const id = decodeURIComponent(raw);
  await requireAdmin(`/admin/orders/${raw}`);
  if (!/^[A-Za-z0-9_-]{4,60}$/.test(id)) notFound();
  const res = await load(() => getOrder(id));
  if (!res.ok) return <ErrorState {...res} />;
  const order = res.data;
  if (!order) notFound();
  const s = order.shipping;
  const p = order.payment;
  const gateway = p.gateway === "razorpay";
  const attempts = p.attempts ?? [];
  const refunds = p.refunds ?? [];
  const timeline = [...(order.timeline ?? [])].sort((a, b) => a.at.localeCompare(b.at)); // chronological (stable for equal times)

  return (
    <>
      <AdminPageHeader
        title={`Order ${order.orderId}`}
        description={`Created ${formatDate(order.createdAt)} · Last updated ${formatDate(order.updatedAt)}`}
        crumbs={[{ label: "Orders", href: "/admin/orders" }, { label: order.orderId }]}
      />
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-5">
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(order.status)}>Order: {cap(order.status)}</Badge>
              <Badge tone={paymentTone(p.status)}>Payment: {paymentStatusLabels[p.status] ?? p.status}</Badge>
              {order.couponCode && <Badge tone="info">Coupon {order.couponCode}</Badge>}
              <span className="ml-auto font-display text-[1.35rem] font-bold text-burgundy">{formatInr(order.totals.total)}</span>
            </div>

            <h2 className="mt-4 font-display text-[1.3rem] font-bold text-burgundy">Payment</h2>
            <dl className="mt-2 grid gap-x-4 gap-y-1.5 font-sans text-sm sm:grid-cols-[auto_1fr]">
              <dt className="text-umber">Method</dt>
              <dd>{p.method === "cod" ? "Cash on Delivery (legacy)" : `Online${gateway ? " · Razorpay" : ""}${p.razorpayMethod ? ` · ${methodLabel(p.razorpayMethod)}` : ""}`}</dd>
              <dt className="text-umber">Payment status</dt>
              <dd>{paymentStatusLabels[p.status] ?? p.status}</dd>
              {gateway && (
                <>
                  <dt className="text-umber">Razorpay order ID</dt>
                  <dd className="break-all font-mono text-xs">{p.razorpayOrderId ?? "—"}</dd>
                  <dt className="text-umber">Razorpay payment ID</dt>
                  <dd className="break-all font-mono text-xs">{p.razorpayPaymentId ?? "Not available yet"}</dd>
                  <dt className="text-umber">Amount charged</dt>
                  <dd>{paise(p.amountPaise)}</dd>
                </>
              )}
              {!gateway && p.reference && (
                <>
                  <dt className="text-umber">Reference</dt>
                  <dd className="break-all font-mono text-xs">{p.reference}</dd>
                </>
              )}
              {p.paidAt && (
                <>
                  <dt className="text-umber">Paid at</dt>
                  <dd>{formatDate(p.paidAt)}</dd>
                </>
              )}
              {(p.refundedPaise ?? 0) > 0 && (
                <>
                  <dt className="text-umber">Refunded</dt>
                  <dd>{paise(p.refundedPaise)}</dd>
                </>
              )}
              {p.failureReason && p.status !== "paid" && (
                <>
                  <dt className="text-umber">Last failure</dt>
                  <dd>{p.failureReason}</dd>
                </>
              )}
            </dl>

            <h2 className="mt-5 font-display text-[1.3rem] font-bold text-burgundy">Items</h2>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[460px] font-sans text-sm">
                <thead>
                  <tr className="border-b border-gold/30 text-left text-xs uppercase tracking-wider text-umber">
                    <th scope="col" className="py-2 pr-3 font-semibold">Product</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Qty</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Unit price</th>
                    <th scope="col" className="py-2 text-right font-semibold">Line total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gold/20">
                  {order.items.map((i, n) => (
                    <tr key={n}>
                      <td className="py-2 pr-3">
                        {i.name}
                        {i.variant && <span className="block text-xs text-umber">{i.variant}{i.sku ? ` · ${i.sku}` : ""}</span>}
                      </td>
                      <td className="py-2 pr-3 text-right">{i.quantity}</td>
                      <td className="py-2 pr-3 text-right">{formatInr(i.unitPrice)}</td>
                      <td className="py-2 text-right font-semibold">{formatInr(i.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="mt-3 space-y-1 border-t border-gold/25 pt-3 font-sans text-sm">
              <div className="flex justify-between"><dt className="text-umber">Subtotal</dt><dd>{formatInr(order.totals.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-umber">Discount</dt><dd>{order.totals.discount > 0 ? `−${formatInr(order.totals.discount)}` : formatInr(0)}</dd></div>
              <div className="flex justify-between"><dt className="text-umber">Delivery</dt><dd>{order.totals.delivery === 0 ? "Free" : formatInr(order.totals.delivery)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>Final amount</dt><dd>{formatInr(order.totals.total)}</dd></div>
            </dl>
            <p className="mt-2 font-sans text-xs text-umber">Prices are a snapshot taken when the order was placed.</p>
          </Card>

          <div className="grid gap-5 md:grid-cols-2">
            <Card>
              <h2 className="font-display text-[1.3rem] font-bold text-burgundy">Customer</h2>
              <p className="mt-2 font-sans text-sm font-semibold">{order.customer.name}</p>
              <p className="font-sans text-sm"><a href={`tel:+91${order.customer.phone}`} className="text-burgundy hover:underline">+91 {order.customer.phone}</a></p>
              {order.customer.email && <p className="break-all font-sans text-sm"><a href={`mailto:${order.customer.email}`} className="hover:underline">{order.customer.email}</a></p>}
            </Card>
            <Card>
              <h2 className="font-display text-[1.3rem] font-bold text-burgundy">Delivery address</h2>
              <address className="mt-2 font-sans text-sm not-italic leading-relaxed">
                {s.house}, {s.street}<br />{s.area}{s.landmark && `, near ${s.landmark}`}<br />{s.city}, {s.state} – {s.pincode}
              </address>
              {s.addressType && <p className="mt-1 font-sans text-xs capitalize text-umber">{s.addressType}</p>}
            </Card>
          </div>

          {gateway && (
            <Card>
              <h2 className="font-display text-[1.3rem] font-bold text-burgundy">Payment attempts ({attempts.length})</h2>
              {attempts.length === 0 ? (
                <p className="mt-2 font-sans text-sm text-umber">No payment attempt has been reported by Razorpay yet.</p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[560px] font-sans text-sm">
                    <thead>
                      <tr className="border-b border-gold/30 text-left text-xs uppercase tracking-wider text-umber">
                        <th scope="col" className="py-2 pr-3 font-semibold">Payment ID</th>
                        <th scope="col" className="py-2 pr-3 font-semibold">Status</th>
                        <th scope="col" className="py-2 pr-3 font-semibold">Method</th>
                        <th scope="col" className="py-2 pr-3 text-right font-semibold">Amount</th>
                        <th scope="col" className="py-2 font-semibold">First seen / updated</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gold/20">
                      {attempts.map((a) => (
                        <tr key={a.paymentId} className="align-top">
                          <td className="py-2 pr-3 font-mono text-xs">{a.paymentId}</td>
                          <td className="py-2 pr-3">
                            <Badge tone={a.status === "captured" ? "good" : a.status === "failed" ? "bad" : a.status === "authorized" ? "info" : "neutral"}>{cap(a.status)}</Badge>
                            {(a.errorCode || a.errorReason) && <span className="mt-0.5 block text-xs text-umber">{[a.errorCode, a.errorReason].filter(Boolean).join(" / ")}</span>}
                          </td>
                          <td className="py-2 pr-3">{methodLabel(a.method)}</td>
                          <td className="py-2 pr-3 text-right">{paise(a.amountPaise)}</td>
                          <td className="py-2 text-xs text-umber">{formatDate(a.firstSeenAt)}<br />{formatDate(a.updatedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {refunds.length > 0 && (
                <>
                  <h3 className="mt-4 font-display text-[1.1rem] font-bold text-burgundy">Refunds</h3>
                  <ul className="mt-1 divide-y divide-gold/20 font-sans text-sm">
                    {refunds.map((r) => (
                      <li key={r.refundId} className="flex flex-wrap justify-between gap-2 py-1.5">
                        <span className="font-mono text-xs">{r.refundId}</span>
                        <span>{paise(r.amountPaise)} · {cap(r.status)} · <span className="text-xs text-umber">{formatDate(r.updatedAt)}</span></span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Card>
          )}

          <Card>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-[1.3rem] font-bold text-burgundy">Payment activity &amp; timeline</h2>
              <p className="font-sans text-xs text-umber">{timeline.length} events · oldest first · append-only audit trail</p>
            </div>
            {timeline.length ? (
              <ol className="relative mt-4 space-y-4 before:absolute before:bottom-2 before:left-[13px] before:top-2 before:w-px before:bg-gold/35">
                {timeline.map((t, n) => (
                  <TimelineItem key={`${t.at}-${n}`} t={t} />
                ))}
              </ol>
            ) : (
              <p className="mt-2 font-sans text-sm text-umber">No activity recorded.</p>
            )}
          </Card>
        </div>

        <div className="space-y-5 xl:sticky xl:top-24 xl:h-fit">
          <Card>
            <h2 className="mb-3 font-display text-[1.3rem] font-bold text-burgundy">Update order</h2>
            <OrderStatusForm order={order} action={saveOrderStatus} />
            {order.notes && <p className="mt-4 rounded-xl bg-gold-pale/60 p-3 font-sans text-sm"><strong>Customer note:</strong> {order.notes}</p>}
          </Card>
          {gateway && (
            <Card>
              <h2 className="mb-3 flex items-center gap-2 font-display text-[1.2rem] font-bold text-burgundy">
                <Globe aria-hidden="true" className="size-4 text-gold-deep" />
                Razorpay
              </h2>
              <VerifyPaymentForm orderId={order.orderId} action={verifyOrderWithRazorpay} />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

export default function OrderPage({ params }: PageProps<"/admin/orders/[id]">) {
  return (
    <Suspense fallback={<AdminLoading label="Loading order" />}>
      <Content params={params} />
    </Suspense>
  );
}
