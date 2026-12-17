"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { onShopBasketChange, readShopBasket } from "@/features/shop/basket";


const svg = (d: string) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const HOME = svg("M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z");
const GRID = svg("M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z");
const BAG = svg("M6 8h12l-1 12H7zM9 8V6a3 3 0 0 1 6 0v2");
const CHAT = svg("M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.6A8 8 0 1 1 21 12z");
const BRUSH = svg("M14.5 4.5l5 5L10 19H5v-5zM12.5 6.5l5 5");

/** The shop's menu at the bottom of the screen: Home, Shop, Customise, Basket, Contact. */
export function ShopBottomNav() {
  const pathname = usePathname() ?? "";
  const [count, setCount] = useState(0);
  useEffect(() => {
    const load = () => setCount(readShopBasket().reduce((n, i) => n + i.quantity, 0));
    load();
    return onShopBasketChange(load);
  }, []);

  const item = (href: string, label: string, icon: React.ReactNode, on: boolean, badge?: number) => (
    <Link href={href} className={`relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${on ? "text-[#f3c64b]" : "text-[#f5e6b8]/80"}`}>
      {on && <span className="absolute top-0.5 h-1 w-1 rounded-full bg-[#f3c64b]" aria-hidden="true" />}
      <span className="relative leading-none">
        {icon}
        {badge ? (
          <span className="absolute -right-2.5 -top-1.5 min-w-4 rounded-full bg-[#f3c64b] px-1 text-[10px] font-bold leading-4 text-[#111111]">{badge}</span>
        ) : null}
      </span>
      {label}
    </Link>
  );

  return (
    <nav aria-label="Shop menu" className="fixed inset-x-0 bottom-0 z-40 border-t border-[#d4a017]/60 bg-[#0b0b0b]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto flex max-w-lg items-end justify-between px-2">
        {item("/classic", "Home", HOME, pathname === "/classic")}
        {item("/classic#categories", "Shop", GRID, false)}
        <Link href="/classic#custom" className="-mt-6 flex flex-1 flex-col items-center gap-1 pb-2 text-[11px] font-bold text-[#f3c64b]">
          <span className="flex h-14 w-14 items-center justify-center rounded-full border-4 border-[#0b0b0b] bg-gradient-to-b from-[#f3c64b] to-[#b8890f] text-[#111111] shadow-lg">
            {BRUSH}
          </span>
          Customise
        </Link>
        {item("/classic/basket", "Basket", BAG, pathname === "/classic/basket", count)}
        {item("/classic#contact", "Contact", CHAT, false)}
      </div>
    </nav>
  );
}
