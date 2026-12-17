import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { getBuyerOrder, shopPaymentsEnabled } from "@/server/shop";
import { CUSTOM_STEPS, DELIVERY_NOTE, formatCedis, READY_DELIVERY_STEPS, READY_STEPS, STATUS_LABELS } from "@/config/shop";
import { PayOrderButton } from "@/features/shop/OrderTools";
import { whatsappLink } from "@/config/forms";

export const metadata: Metadata = { title: "My order | ARUKAH CLASSIC", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ClassicOrderPage({ params, searchParams }: PageProps<"/classic/order/[ref]">) {
  const { ref } = await params;
  const query = await searchParams;
  const key = String(query.k ?? "");
  const order = await getBuyerOrder(String(ref).toUpperCase(), key);

  if (!order) {
    return (
      <div className="py-16">
        <Container>
          <div className="mx-auto max-w-md text-center">
            <h1 className="text-2xl font-bold">Order not found</h1>
            <p className="mt-2 text-sm text-foreground/70">Open your order with its number and your phone number.</p>
            <Link href="/classic/order" className="mt-4 inline-flex rounded-full bg-brand-primary px-5 py-2 text-sm font-semibold text-brand-on-primary">
              Track my order
            </Link>
          </div>
        </Container>
      </div>
    );
  }

  const steps = order.kind === "custom" ? CUSTOM_STEPS : order.paymentMethod === "delivery" ? READY_DELIVERY_STEPS : READY_STEPS;
  const current = steps.indexOf(order.status);
  const canPay =
    shopPaymentsEnabled() &&
    !order.paid &&
    order.total != null &&
    ((order.kind === "ready" && order.status === "new") || (order.kind === "custom" && order.status === "price_set"));
  const justPaid = query.paid === "1";
  const whatsapp = whatsappLink(`Hello ARUKAH CLASSIC, this is about my order ${order.reference}.`);

  return (
    <div data-brand="footwear" className="py-8">
      <Container>
        <div className="mx-auto max-w-xl">
          {justPaid && order.paid && (
            <p className="mb-4 rounded-2xl bg-green-50 p-4 text-sm font-semibold text-green-950 dark:bg-green-950 dark:text-green-100">
              Thank you! Your payment was received. We will start on your order.
            </p>
          )}
          <p className="text-sm text-foreground/60">ARUKAH CLASSIC order</p>
          <h1 className="font-mono text-3xl font-bold">{order.reference}</h1>
          <p className="mt-1 text-sm">
            Status: <strong>{STATUS_LABELS[order.status]}</strong>
            {order.paid && order.status !== "paid" && " · Paid"}
          </p>
          <p className="mt-2 text-xs text-foreground/60">Bookmark this page to check your order again. Keep your order number.</p>

          {order.status === "cancelled" ? (
            <p className="mt-5 rounded-xl bg-black/5 p-4 text-sm dark:bg-white/10">This order was cancelled. Message us on WhatsApp if you have a question.</p>
          ) : (
            <ol className="mt-5 flex flex-col gap-2">
              {steps.map((s, i) => (
                <li key={s} className="flex items-center gap-3 text-sm">
                  <span
                    className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-xs font-bold ${
                      i <= current ? "bg-brand-primary text-brand-on-primary" : "bg-black/10 text-foreground/50 dark:bg-white/10"
                    }`}
                  >
                    {i < current ? "✓" : i + 1}
                  </span>
                  <span className={i === current ? "font-semibold" : i < current ? "" : "text-foreground/50"}>{STATUS_LABELS[s]}</span>
                </li>
              ))}
            </ol>
          )}

          {order.kind === "custom" && order.status === "request" && (
            <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
              We received your request. We will message you on WhatsApp to agree the price. After that, you can pay on this page.
            </p>
          )}

          {canPay && (
            <div className="mt-5 rounded-2xl border border-brand-primary-text p-4">
              <p className="text-sm">Amount to pay now</p>
              <p className="text-2xl font-bold">{formatCedis(order.total!)}</p>
              <div className="mt-3">
                <PayOrderButton reference={order.reference} accessKey={order.key} label={`Pay ${formatCedis(order.total!)}`} />
              </div>
              {query.pay === "retry" && <p className="mt-2 text-xs text-foreground/70">Your order is saved. The payment page did not open, so please try again.</p>}
            </div>
          )}
          {!canPay && !order.paid && order.status === "new" && (
            <p className="mt-5 rounded-xl bg-black/5 p-4 text-sm dark:bg-white/10">Online payment isn&apos;t available right now. Please message us on WhatsApp to pay.</p>
          )}

          <h2 className="mt-8 font-bold">Items</h2>
          <ul className="mt-2 divide-y divide-black/10 rounded-2xl border border-black/10 dark:divide-white/10 dark:border-white/10">
            {order.items.map((item, i) => (
              <li key={i} className="flex justify-between gap-3 p-3 text-sm">
                <span>
                  {item.quantity} × {item.name}
                  {(item.size || item.colour) && (
                    <span className="block text-xs text-foreground/60">{[item.size && `Size ${item.size}`, item.colour].filter(Boolean).join(", ")}</span>
                  )}
                </span>
                {item.line != null && <span className="font-semibold">{formatCedis(item.line)}</span>}
              </li>
            ))}
            {order.printText && <li className="p-3 text-sm">To print: “{order.printText}”</li>}
            <li className="flex justify-between p-3 font-bold">
              <span>Total for items</span>
              <span>{order.total != null ? formatCedis(order.total) : "Price to be agreed"}</span>
            </li>
          </ul>

          <p className="mt-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-950 dark:bg-blue-950 dark:text-blue-100">
            <strong>Delivery:</strong> {DELIVERY_NOTE}
          </p>
          <p className="mt-3 text-sm text-foreground/70">
            Deliver to: {order.name}, {order.town}
            {order.pickup && ` (by ${order.pickup})`}
          </p>
          {order.stockShort && (
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
              One item ran out just before your payment. We will contact you on WhatsApp to sort it out.
            </p>
          )}

          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex rounded-full bg-[#25D366] px-6 py-2.5 text-sm font-semibold text-black"
          >
            Message us on WhatsApp
          </a>
          <p className="mt-6 text-sm">
            <Link href="/classic" className="font-semibold underline">
              Back to the shop
            </Link>
          </p>
        </div>
      </Container>
    </div>
  );
}
