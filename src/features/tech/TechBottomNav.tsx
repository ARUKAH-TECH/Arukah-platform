"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { techWhatsApp } from "@/config/tech";

const svg = (d: string) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const HOME = svg("M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z");
const GRID = svg("M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z");
const QUOTE = svg("M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6");
const WORK = svg("M3 7h18v13H3zM8 7V4h8v3M3 12h18");
const CHAT = svg("M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.6A8 8 0 1 1 21 12z");

/** ARUKAH TECH menu at the bottom of the screen: Home, Services, Get a quote, Our work, Contact. */
export function TechBottomNav() {
  const pathname = usePathname() ?? "";

  const item = (href: string, label: string, icon: React.ReactNode, on: boolean) => (
    <Link href={href} className={`relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${on ? "text-[#f3c64b]" : "text-[#f5e6b8]/80"}`}>
      {on && <span className="absolute top-0.5 h-1 w-1 rounded-full bg-[#f3c64b]" aria-hidden="true" />}
      <span className="leading-none">{icon}</span>
      {label}
    </Link>
  );

  return (
    <nav aria-label="ARUKAH TECH menu" className="fixed inset-x-0 bottom-0 z-40 border-t border-[#d4a017]/60 bg-[#0b0b0b]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto flex max-w-lg items-end justify-between px-2">
        {item("/tech", "Home", HOME, pathname === "/tech")}
        {item("/tech#services", "Services", GRID, false)}
        <a
          href={techWhatsApp("Hello ARUKAH TECH, I would like a quote. Here is what I need: ")}
          target="_blank"
          rel="noopener noreferrer"
          className="-mt-6 flex flex-1 flex-col items-center gap-1 pb-2 text-[11px] font-bold text-[#f3c64b]"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full border-4 border-[#0b0b0b] bg-gradient-to-b from-[#f3c64b] to-[#b8890f] text-[#111111] shadow-lg">
            {QUOTE}
          </span>
          Get a quote
        </a>
        {item("/tech#work", "Our work", WORK, false)}
        {item("/tech#contact", "Contact", CHAT, false)}
      </div>
    </nav>
  );
}
