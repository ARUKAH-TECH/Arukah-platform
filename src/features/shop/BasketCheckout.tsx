"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { checkoutReady } from "@/features/shop/actions";
import { onShopBasketChange, readShopBasket, writeShopBasket, type ShopBasketItem } from "@/features/shop/basket";
import { ContactFields, contactFromForm } from "@/features/shop/ContactFields";
import { DELIVERY_NOTE, formatCedis } from "@/config/shop";

export function BasketCheckout({ onlineEnabled }: { onlineEnabled: boolean }) {
  const [items, setItems] = useState<ShopBasketItem[] | null>(null);
  const [method, setMethod] = useState<"online" | "delivery">(onlineEnabled ? "online" : "delivery");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const load = () => setItems(readShopBasket());
    load();
    return onShopBasketChange(load);
  }, []);

  if (items === null) return <p className="text-sm text-foreground/60">Loading your basket…</p>;
  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-[#ebe2c9] bg-[#ffffff] p-6 text-center">
        <p className="font-semibold">Your basket is empty.</p>
        <Link href="/classic" className="mt-3 inline-flex rounded-full bg-brand-primary px-5 py-2 text-sm font-semibold text-brand-on-primary">
          Shop ARUKAH CLASSIC
        </Link>
      </div>
    );
  }

  const total = items.reduce((n, i) => n + i.unitPrice * i.quantity, 0);

  function setQty(index: number, quantity: number) {
    const next = [...(items ?? [])];
    if (quantity <= 0) next.splice(index, 1);
    else next[index] = { ...next[index], quantity: Math.min(50, quantity) };
    writeShopBasket(next);
  }

  function submit(form: FormData) {
    setError("");
    startTransition(async () => {
      const result = await checkoutReady({
        contact: contactFromForm(form),
        method,
        lines: (items ?? []).map((i) => ({ productId: i.productId, size: i.size, colour: i.colour, quantity: i.quantity })),
        website: String(form.get("website") ?? ""),
      });
      if (result.ok) {
        writeShopBasket([]);
        window.location.assign(result.next);
      } else setError(result.message);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <ul className="flex flex-col divide-y divide-[#ebe2c9] rounded-2xl border border-[#ebe2c9] bg-[#ffffff]">
        {items.map((item, index) => (
          <li key={`${item.productId}-${item.size}-${item.colour}`} className="flex gap-3 p-3">
            {item.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.photo} alt="" className="h-16 w-16 flex-none rounded-lg object-cover" />
            ) : (
              <div className="classic-placeholder flex h-16 w-16 flex-none items-center justify-center rounded-lg">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/branding/classic/crown.webp" alt="" className="w-10" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{item.name}</p>
              <p className="text-xs text-foreground/60">
                {[item.size && `Size ${item.size}`, item.colour].filter(Boolean).join(", ")}
                {(item.size || item.colour) && " · "}
                {formatCedis(item.unitPrice)} each
              </p>
              <div className="mt-2 flex items-center gap-2">
                <button type="button" onClick={() => setQty(index, item.quantity - 1)} aria-label="One less" className="h-8 w-8 rounded-full border border-[#dccfa8]">
                  −
                </button>
                <span className="w-6 text-center text-sm font-semibold">{item.quantity}</span>
                <button type="button" onClick={() => setQty(index, item.quantity + 1)} aria-label="One more" className="h-8 w-8 rounded-full border border-[#dccfa8]">
                  +
                </button>
                <button type="button" onClick={() => setQty(index, 0)} className="ml-auto text-xs font-semibold underline">
                  Remove
                </button>
              </div>
            </div>
          </li>
        ))}
        <li className="flex justify-between p-3 font-bold">
          <span>Total for items</span>
          <span>{formatCedis(total)}</span>
        </li>
      </ul>

      <p className="rounded-xl bg-[#fbf3dc] p-3 text-sm text-[#3f3a30]">
        <strong>Delivery:</strong> {DELIVERY_NOTE}
      </p>

      <form action={submit} className="flex flex-col gap-4">
        <ContactFields />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">How do you want to pay?</legend>
          {onlineEnabled && (
            <label className={`flex items-start gap-3 rounded-xl border p-3 ${method === "online" ? "border-brand-primary-text" : "border-[#dccfa8]"}`}>
              <input type="radio" name="method" checked={method === "online"} onChange={() => setMethod("online")} className="mt-1" />
              <span>
                <span className="block font-semibold">Pay online now</span>
                <span className="text-xs text-foreground/70">Mobile Money or card, secured by Paystack.</span>
              </span>
            </label>
          )}
          <label className={`flex items-start gap-3 rounded-xl border p-3 ${method === "delivery" ? "border-brand-primary-text" : "border-[#dccfa8]"}`}>
            <input type="radio" name="method" checked={method === "delivery"} onChange={() => setMethod("delivery")} className="mt-1" />
            <span>
              <span className="block font-semibold">Pay on delivery</span>
              <span className="text-xs text-foreground/70">Pay for the items when you receive them. We will confirm on WhatsApp.</span>
            </span>
          </label>
        </fieldset>

        {error && (
          <p role="alert" className="text-sm font-medium text-red-700">
            {error}
          </p>
        )}
        <button type="submit" disabled={pending} className="rounded-full bg-brand-primary px-6 py-3 font-semibold text-brand-on-primary disabled:opacity-50">
          {pending ? "Sending your order…" : method === "online" ? `Place order and pay ${formatCedis(total)}` : "Place order (pay on delivery)"}
        </button>
        <p className="text-xs text-foreground/60">The final price comes from our shop list when you order. Delivery is paid separately when you collect.</p>
      </form>
    </div>
  );
}

/** Small basket button shown on the shop pages. */
export function BasketButton() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const load = () => setCount(readShopBasket().reduce((n, i) => n + i.quantity, 0));
    load();
    return onShopBasketChange(load);
  }, []);
  if (count === 0) return null;
  return (
    <Link
      href="/classic/basket"
      className="fixed bottom-20 right-4 z-40 rounded-full bg-brand-primary px-5 py-3 text-sm font-bold text-brand-on-primary shadow-lg"
    >
      🛒 Basket ({count})
    </Link>
  );
}
