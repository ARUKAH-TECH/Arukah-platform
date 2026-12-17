import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { AdminShell } from "@/features/admin/AdminShell";
import { formatCedis, STATUS_LABELS, whatsappNumber, type OrderStatus } from "@/config/shop";
import { orderLink } from "@/server/shop";
import { CancelForm, MarkPaidForm, NoteForm, SetPriceForm, StatusForm } from "@/features/admin/cms/ShopOrderForms";

export const metadata: Metadata = { title: "ARUKAH CLASSIC order" };

export default async function ShopOrderPage({ params }: PageProps<"/admin/shop/orders/[id]">) {
  const admin = await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: o }, { data: items }, { data: events }, { data: payments }] = await Promise.all([
    supabase.from("shop_orders").select("*").eq("id", id).maybeSingle(),
    supabase.from("shop_order_items").select("*").eq("order_id", id),
    supabase.from("shop_order_events").select("*").eq("order_id", id).order("created_at"),
    supabase.from("shop_payments").select("reference, amount_ghs, status, channel, fees_ghs, created_at").eq("order_id", id).order("created_at"),
  ]);
  if (!o) notFound();

  // The buyer's photo or logo is private: open it through a 10-minute link.
  let photoUrl: string | null = null;
  if (o.upload_path) {
    const { data } = await createServiceClient().storage.from("shop-uploads").createSignedUrl(o.upload_path, 600);
    photoUrl = data?.signedUrl ?? null;
  }

  const status = o.status as OrderStatus;
  const link = orderLink(o.reference, o.access_key, true);
  const wa = whatsappNumber(o.phone);
  const waText =
    o.kind === "custom" && status === "price_set"
      ? `Hello ${o.customer_name}, thank you for your ARUKAH CLASSIC order ${o.reference}. The agreed price is ${formatCedis(Number(o.total_ghs))}. Please pay here with Mobile Money or card: ${link}\nWe start work as soon as payment is confirmed. Delivery is paid when you collect.`
      : `Hello ${o.customer_name}, this is ARUKAH CLASSIC about your order ${o.reference}. You can follow it here: ${link}`;
  const waLink = wa ? `https://wa.me/${wa}?text=${encodeURIComponent(waText)}` : null;
  const open = status !== "cancelled";
  const canWork = o.paid || (o.kind === "ready" && o.payment_method === "delivery");

  return (
    <AdminShell email={admin.email}>
      <Link href="/admin/shop" className="text-sm text-foreground/60 hover:text-brand-primary-text">
        ← All orders
      </Link>
      <h1 className="mt-2 font-mono text-2xl font-bold">{o.reference}</h1>
      <p className="mt-1 text-sm">
        <strong>{STATUS_LABELS[status] ?? status}</strong> · {o.kind === "custom" ? "Custom item" : "Ready items"} ·{" "}
        {o.paid ? `Paid ${formatCedis(Number(o.amount_paid_ghs ?? 0))}` : o.payment_method === "delivery" ? "Pay on delivery (not yet paid)" : "Not paid"}
      </p>
      {o.stock_short && (
        <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-900 dark:bg-red-950 dark:text-red-100">
          This order was paid, but there was not enough stock left. Contact the buyer: offer another item or refund.
        </p>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900">
          <h2 className="font-semibold">Buyer</h2>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-foreground/60">Name</dt>
            <dd>{o.customer_name}</dd>
            <dt className="text-foreground/60">Phone</dt>
            <dd>{o.phone}</dd>
            <dt className="text-foreground/60">Town</dt>
            <dd>{o.town}</dd>
            <dt className="text-foreground/60">Bus or courier</dt>
            <dd>{o.pickup || "not given"}</dd>
            {o.customer_note && (
              <>
                <dt className="text-foreground/60">Note</dt>
                <dd className="whitespace-pre-line">{o.customer_note}</dd>
              </>
            )}
          </dl>
          {waLink && (
            <a href={waLink} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex rounded-full bg-[#25D366] px-5 py-2 text-sm font-semibold text-black">
              {o.kind === "custom" && status === "price_set" ? "Send pay link on WhatsApp" : "WhatsApp the buyer"}
            </a>
          )}
          <p className="mt-3 break-all text-xs text-foreground/60">Buyer&apos;s order page: {link}</p>
        </section>

        <section className="rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900">
          <h2 className="font-semibold">Items</h2>
          <ul className="mt-2 divide-y divide-black/5 text-sm dark:divide-white/5">
            {(items ?? []).map((i) => (
              <li key={i.id} className="flex justify-between gap-2 py-1.5">
                <span>
                  {i.quantity} × {i.product_name}
                  {(i.size || i.colour) && <span className="block text-xs text-foreground/60">{[i.size && `Size ${i.size}`, i.colour].filter(Boolean).join(", ")}</span>}
                </span>
                {i.line_total_ghs != null && <span>{formatCedis(Number(i.line_total_ghs))}</span>}
              </li>
            ))}
          </ul>
          {o.print_text && (
            <p className="mt-2 text-sm">
              <span className="text-foreground/60">To print:</span> “{o.print_text}”
            </p>
          )}
          {photoUrl && (
            <a href={photoUrl} target="_blank" rel="noopener noreferrer" className="mt-3 block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoUrl} alt="Buyer's photo or logo" className="max-h-60 rounded-lg" />
              <span className="text-xs underline">Open the photo (link works for 10 minutes)</span>
            </a>
          )}
          <p className="mt-3 border-t border-black/10 pt-2 text-sm font-bold dark:border-white/10">
            Total: {o.total_ghs != null ? formatCedis(Number(o.total_ghs)) : "price not set yet"}
          </p>
          <p className="text-xs text-foreground/60">Delivery is paid by the buyer when collecting.</p>
          {o.payment_reference && <p className="mt-1 text-xs text-foreground/60">Payment: {o.payment_reference}</p>}
        </section>
      </div>

      {open && (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {o.kind === "custom" && !o.paid && ["request", "price_set"].includes(status) && (
            <SetPriceForm id={o.id} current={o.total_ghs != null ? String(o.total_ghs) : ""} />
          )}
          {canWork ? (
            <StatusForm id={o.id} status={status} options={["making", "sent", "delivered"]} />
          ) : (
            <p className="rounded-2xl border border-dashed border-black/20 p-4 text-sm text-foreground/70 dark:border-white/20">
              Work starts after payment is confirmed. Progress can be changed once the order is paid.
            </p>
          )}
          {!o.paid && !(o.kind === "custom" && status === "request") && (
            <MarkPaidForm id={o.id} suggested={o.total_ghs != null ? String(o.total_ghs) : ""} />
          )}
          <NoteForm id={o.id} note={o.admin_note} />
          <CancelForm id={o.id} paid={o.paid} />
        </div>
      )}

      {(payments ?? []).length > 0 && (
        <section className="mt-6">
          <h2 className="font-semibold">Online payment attempts</h2>
          <ul className="mt-2 text-sm">
            {(payments ?? []).map((p) => (
              <li key={p.reference} className="py-1">
                <span className="font-mono">{p.reference}</span> · {formatCedis(Number(p.amount_ghs))} · {p.status}
                {p.channel && ` · ${p.channel}`}
                {p.fees_ghs != null && ` · Paystack fee ${formatCedis(Number(p.fees_ghs))}`}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6">
        <h2 className="font-semibold">History</h2>
        <ul className="mt-2 text-sm">
          {(events ?? []).map((e) => (
            <li key={e.id} className="py-1">
              <span className="text-foreground/60">
                {new Date(e.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Accra" })}
              </span>{" "}
              · {e.action.replace(/_/g, " ")}
              {e.detail && `: ${e.detail}`} <span className="text-foreground/50">({e.actor})</span>
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}
