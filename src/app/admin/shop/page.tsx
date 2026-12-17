import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { createClient } from "@/lib/supabase/server";
import { AdminShell } from "@/features/admin/AdminShell";
import { formatCedis, STATUS_LABELS, type OrderStatus } from "@/config/shop";
import { ShopTabs } from "./ShopTabs";

export const metadata: Metadata = { title: "ARUKAH CLASSIC orders" };

const FILTERS: { id: string; label: string; statuses: OrderStatus[] | null }[] = [
  { id: "open", label: "Open", statuses: ["new", "pay_on_delivery", "request", "price_set", "paid", "making", "sent"] },
  { id: "todo", label: "Needs action", statuses: ["pay_on_delivery", "request", "paid"] },
  { id: "custom", label: "Custom requests", statuses: ["request", "price_set"] },
  { id: "sent", label: "Sent", statuses: ["sent"] },
  { id: "done", label: "Delivered", statuses: ["delivered"] },
  { id: "cancelled", label: "Cancelled", statuses: ["cancelled"] },
  { id: "all", label: "All", statuses: null },
];

const BADGE: Partial<Record<OrderStatus, string>> = {
  new: "bg-black/5 text-foreground/70 dark:bg-white/10",
  pay_on_delivery: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  request: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  price_set: "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200",
  paid: "bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200",
  delivered: "bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200",
  cancelled: "bg-black/5 text-foreground/50 dark:bg-white/10",
};

export default async function ShopOrdersPage({ searchParams }: PageProps<"/admin/shop">) {
  const admin = await requireAdmin();
  const { show } = await searchParams;
  const filter = FILTERS.find((f) => f.id === show) ?? FILTERS[0];
  const supabase = await createClient();

  let query = supabase
    .from("shop_orders")
    .select("id, reference, kind, status, payment_method, customer_name, town, item_count, total_ghs, paid, stock_short, created_at")
    .order("created_at", { ascending: false })
    .limit(300);
  if (filter.statuses) query = query.in("status", filter.statuses);
  const [{ data: orders }, { data: paidRows }] = await Promise.all([
    query,
    supabase.from("shop_orders").select("amount_paid_ghs, paid_at").eq("paid", true).neq("status", "cancelled").limit(5000),
  ]);

  // Sales totals by month (money received, Ghana time = GMT).
  const months = new Map<string, { total: number; count: number }>();
  for (const r of paidRows ?? []) {
    if (!r.paid_at) continue;
    const key = String(r.paid_at).slice(0, 7);
    const m = months.get(key) ?? { total: 0, count: 0 };
    m.total += Number(r.amount_paid_ghs ?? 0);
    m.count += 1;
    months.set(key, m);
  }
  const monthRows = [...months.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12);

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">ARUKAH CLASSIC shop</h1>
      <ShopTabs active="/admin/shop" />

      <section className="mt-6 rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900">
        <h2 className="font-semibold">Sales by month</h2>
        <p className="text-xs text-foreground/60">Money received (online and recorded by hand). Cancelled orders are left out.</p>
        {monthRows.length ? (
          <table className="mt-3 w-full text-sm">
            <tbody>
              {monthRows.map(([month, m]) => (
                <tr key={month} className="border-t border-black/5 dark:border-white/5">
                  <td className="py-1.5">{new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</td>
                  <td className="py-1.5 text-right text-foreground/60">{m.count} order{m.count === 1 ? "" : "s"}</td>
                  <td className="py-1.5 text-right font-semibold">{formatCedis(m.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-2 text-sm text-foreground/60">No paid orders yet.</p>
        )}
      </section>

      <nav className="mt-6 flex flex-wrap gap-2 text-sm">
        {FILTERS.map((f) => (
          <Link
            key={f.id}
            href={f.id === "open" ? "/admin/shop" : `/admin/shop?show=${f.id}`}
            className={`rounded-full border px-3 py-1 ${f.id === filter.id ? "border-brand-primary-text font-medium" : "border-black/10 dark:border-white/10"}`}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      {!orders?.length ? (
        <p className="mt-8 text-sm text-foreground/60">No orders here.</p>
      ) : (
        <ul className="mt-4 flex flex-col divide-y divide-black/5 overflow-hidden rounded-2xl border border-black/10 bg-white dark:divide-white/5 dark:border-white/10 dark:bg-zinc-900">
          {orders.map((o) => (
            <li key={o.id}>
              <Link href={`/admin/shop/orders/${o.id}`} className="flex flex-col gap-1 px-4 py-3 hover:bg-black/[0.03] dark:hover:bg-white/5">
                <span className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${BADGE[o.status as OrderStatus] ?? "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200"}`}>
                    {STATUS_LABELS[o.status as OrderStatus] ?? o.status}
                  </span>
                  {o.kind === "custom" && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-black">Custom</span>}
                  {o.stock_short && <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">Stock short</span>}
                  <span className="font-mono text-sm font-semibold">{o.reference}</span>
                  <span className="text-sm">{o.customer_name}</span>
                </span>
                <span className="text-xs text-foreground/60">
                  {o.item_count} item{o.item_count === 1 ? "" : "s"} · {o.total_ghs != null ? formatCedis(Number(o.total_ghs)) : "price not set"} · {o.paid ? "Paid" : o.payment_method === "delivery" ? "Pay on delivery" : "Not paid"} · {o.town} ·{" "}
                  {new Date(o.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Accra" })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}
