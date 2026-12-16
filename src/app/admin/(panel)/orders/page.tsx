import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";

import { AdminLoading, AdminPageHeader, Badge, EmptyState, ErrorState, formatDate, formatInr, matchesQ, TableWrap, td, th } from "@/components/admin/ui";
import { paymentTone, statusTone } from "@/components/admin/orderTones";
import { UNPAID_PAYMENT_STATUSES } from "@/lib/admin/payment-rules";
import { orderStatuses, paymentStatuses, paymentStatusLabels } from "@/lib/admin/schemas";
import { requireAdmin } from "@/lib/server/auth";
import { load } from "@/lib/server/load";
import { listOrderSummaries } from "@/lib/server/repo/catalog";

export const metadata: Metadata = { title: "Orders" };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const UNPAID: readonly string[] = UNPAID_PAYMENT_STATUSES;
const PAGE_SIZE = 50;

async function OrdersContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin("/admin/orders");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const status = typeof params.status === "string" && (orderStatuses as readonly string[]).includes(params.status) ? params.status : "";
  const payment = typeof params.payment === "string" && (paymentStatuses as readonly string[]).includes(params.payment) ? params.payment : "";
  const pageRaw = typeof params.page === "string" ? Number(params.page) : 1;
  const res = await load(listOrderSummaries);
  if (!res.ok) return <ErrorState {...res} />;
  const orders = res.data;
  // Online checkouts that were never paid are attempts, not orders: hidden unless
  // the admin filters by an unpaid payment status or searches.
  const isUnpaidAttempt = (o: (typeof orders)[number]) => o.payment.method === "online" && o.status === "pending" && UNPAID.includes(o.payment.status);
  const showAttempts = UNPAID.includes(payment) || !!q;
  const hiddenAttempts = showAttempts ? 0 : orders.filter(isUnpaidAttempt).length;
  const matchesSearch = (o: (typeof orders)[number]) =>
    matchesQ(
      q,
      o.orderId,
      o.customer.name,
      o.customer.phone,
      o.customer.email,
      o.payment.razorpayOrderId,
      o.payment.razorpayPaymentId,
      o.payment.reference,
      ...(o.payment.attempts ?? []).map((a) => a.paymentId),
    );
  const rows = orders.filter(
    (o) => (showAttempts || !isUnpaidAttempt(o)) && matchesSearch(o) && (!status || o.status === status) && (!payment || o.payment.status === payment),
  );
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Number.isFinite(pageRaw) ? Math.min(totalPages, Math.max(1, Math.trunc(pageRaw))) : 1;
  const pageRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const pageHref = (n: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (status) sp.set("status", status);
    if (payment) sp.set("payment", payment);
    if (n > 1) sp.set("page", String(n));
    const qs = sp.toString();
    return `/admin/orders${qs ? `?${qs}` : ""}`;
  };
  const counts = Object.fromEntries(paymentStatuses.map((p) => [p, orders.filter((o) => o.payment.status === p).length])) as Record<string, number>;
  const chipHref = (p: string) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (status) sp.set("status", status);
    if (p) sp.set("payment", p);
    const qs = sp.toString();
    return `/admin/orders${qs ? `?${qs}` : ""}`;
  };

  return (
    <>
      <nav aria-label="Payment status" className="-mx-1 mb-3 overflow-x-auto px-1 pb-1">
        <ul className="flex w-max gap-2">
          {["", ...paymentStatuses].map((p) => {
            const active = p === payment;
            return (
              <li key={p || "all"}>
                <Link
                  href={chipHref(p)}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 font-sans text-xs font-semibold transition-colors ${
                    active ? "border-burgundy bg-burgundy text-ivory" : "border-gold/45 bg-ivory text-umber hover:border-burgundy hover:text-burgundy"
                  }`}
                >
                  {p ? paymentStatusLabels[p as keyof typeof paymentStatusLabels] : "All payments"}
                  <span className={`rounded-full px-1.5 py-px text-[0.68rem] ${active ? "bg-ivory/20" : "bg-cream"}`}>{p ? counts[p] : orders.length}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <Form action="/admin/orders" replace scroll={false} className="mb-4 flex flex-wrap items-end gap-2" role="search" aria-label="Filter orders">
        <label className="min-w-[220px] flex-1 font-sans text-xs font-semibold text-umber">
          Search
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Order ID, customer, phone, Razorpay payment ID"
            className="mt-1 block h-10 w-full rounded-xl border border-gold/45 bg-ivory px-3 text-sm"
          />
        </label>
        <label className="font-sans text-xs font-semibold text-umber">
          Order status
          <select name="status" defaultValue={status} className="mt-1 block h-10 rounded-xl border border-gold/45 bg-ivory px-3 text-sm">
            <option value="">All</option>
            {orderStatuses.map((s) => <option key={s} value={s}>{cap(s)}</option>)}
          </select>
        </label>
        <label className="font-sans text-xs font-semibold text-umber">
          Payment
          <select name="payment" defaultValue={payment} className="mt-1 block h-10 rounded-xl border border-gold/45 bg-ivory px-3 text-sm">
            <option value="">All</option>
            {paymentStatuses.map((s) => <option key={s} value={s}>{paymentStatusLabels[s]}</option>)}
          </select>
        </label>
        <button type="submit" className="h-10 rounded-xl border border-gold/50 px-4 font-sans text-sm font-semibold text-burgundy hover:bg-gold-pale">Apply</button>
        <p role="status" className="w-full font-sans text-sm text-umber sm:ml-auto sm:w-auto">
          {rows.length} of {orders.length} orders{totalPages > 1 && ` · page ${currentPage} of ${totalPages}`}
          {hiddenAttempts > 0 && <span className="block text-xs">{hiddenAttempts} unpaid online checkout {hiddenAttempts === 1 ? "attempt" : "attempts"} hidden (filter by Pending, Authorized, Failed or Cancelled to view)</span>}
        </p>
      </Form>

      {orders.length === 0 ? (
        <EmptyState
          title="No orders yet"
          text="Paid online (Razorpay) orders appear here automatically. All storefront orders are prepaid online; Cash on Delivery is not offered."
        />
      ) : rows.length === 0 ? (
        <EmptyState title="No orders match" text="Try a different search or filter." />
      ) : (
        <>
          {/* Phones: cards */}
          <ul className="space-y-3 md:hidden">
            {pageRows.map((o) => (
              <li key={o.orderId}>
                <Link href={`/admin/orders/${encodeURIComponent(o.orderId)}`} className="block rounded-2xl border border-gold/35 bg-ivory p-4 hover:border-burgundy">
                  <div className="flex items-start justify-between gap-3">
                    <span className="break-all font-mono text-xs font-semibold text-burgundy">{o.orderId}</span>
                    <span className="font-sans text-sm font-semibold">{formatInr(o.totals.total)}</span>
                  </div>
                  <p className="mt-1 font-sans text-sm">{o.customer.name} <span className="text-xs text-umber">· {o.customer.phone}</span></p>
                  <p className="font-sans text-xs text-umber">{formatDate(o.createdAt)}</p>
                  <p className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tone={statusTone(o.status)}>{cap(o.status)}</Badge>
                    <Badge tone={paymentTone(o.payment.status)}>{paymentStatusLabels[o.payment.status] ?? o.payment.status}</Badge>
                  </p>
                </Link>
              </li>
            ))}
          </ul>
          {/* Tablet / desktop: table */}
          <div className="hidden md:block">
            <TableWrap label="Orders">
              <thead>
                <tr>
                  <th scope="col" className={th}>Order</th>
                  <th scope="col" className={th}>Created</th>
                  <th scope="col" className={th}>Customer</th>
                  <th scope="col" className={th}>Total</th>
                  <th scope="col" className={th}>Order status</th>
                  <th scope="col" className={th}>Payment</th>
                  <th scope="col" className={th}>Razorpay payment</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((o) => (
                  <tr key={o.orderId} className="hover:bg-cream/40">
                    <td className={td}>
                      <Link href={`/admin/orders/${encodeURIComponent(o.orderId)}`} className="font-mono text-xs font-semibold text-burgundy hover:underline">{o.orderId}</Link>
                    </td>
                    <td className={`${td} whitespace-nowrap text-xs`}>{formatDate(o.createdAt)}</td>
                    <td className={td}>{o.customer.name}<div className="text-xs text-umber">{o.customer.phone} · {o.shipping.city}</div></td>
                    <td className={td}>{formatInr(o.totals.total)}</td>
                    <td className={td}><Badge tone={statusTone(o.status)}>{cap(o.status)}</Badge></td>
                    <td className={td}><Badge tone={paymentTone(o.payment.status)}>{paymentStatusLabels[o.payment.status] ?? o.payment.status}</Badge></td>
                    <td className={`${td} font-mono text-xs`}>{o.payment.razorpayPaymentId ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </div>
          {totalPages > 1 && (
            <nav aria-label="Orders pages" className="mt-4 flex items-center justify-between gap-3 font-sans text-sm">
              {currentPage > 1 ? (
                <Link href={pageHref(currentPage - 1)} className="rounded-xl border border-gold/50 px-4 py-2 font-semibold text-burgundy hover:bg-gold-pale">← Newer</Link>
              ) : <span />}
              <span className="text-umber">Page {currentPage} of {totalPages}</span>
              {currentPage < totalPages ? (
                <Link href={pageHref(currentPage + 1)} className="rounded-xl border border-gold/50 px-4 py-2 font-semibold text-burgundy hover:bg-gold-pale">Older →</Link>
              ) : <span />}
            </nav>
          )}
        </>
      )}
    </>
  );
}

export default function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  return (
    <>
      <AdminPageHeader title="Orders" description="Track orders, payment status, payment attempts and refunds." crumbs={[{ label: "Orders" }]} />
      <Suspense fallback={<AdminLoading label="Loading orders" />}>
        <OrdersContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
