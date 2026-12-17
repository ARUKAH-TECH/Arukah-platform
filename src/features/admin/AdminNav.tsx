"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ADMIN_AREAS, type AdminArea } from "@/features/admin/sections";

/**
 * Admin menu: two buttons, Education & Ministry on the left and Business on
 * the right. Each drops down its own sections, grouped. The one you are in
 * is gold. A menu closes when you pick a section, tap outside, or press Escape.
 */
export function AdminNav() {
  const pathname = usePathname();
  // Which menu is open, and on which page (so it is closed again after moving to another page).
  const [openState, setOpenState] = useState<{ area: AdminArea["id"]; on: string } | null>(null);
  const openArea = openState?.on === pathname ? openState.area : null;
  const setOpen = (area: AdminArea["id"] | null) => setOpenState(area ? { area, on: pathname } : null);
  const box = useRef<HTMLDivElement>(null);

  const active = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`));
  const currentIn = (area: AdminArea) => area.groups.flatMap((g) => g.sections).find((s) => active(s.href));

  useEffect(() => {
    if (!openArea) return;
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpenState(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenState(null);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [openArea]);

  const link = (href: string, label: string) => {
    const on = active(href);
    return (
      <Link
        href={href}
        onClick={() => setOpenState(null)}
        aria-current={on ? "page" : undefined}
        className={`block rounded-xl px-3 py-2 text-sm ${on ? "bg-[var(--admin-gold)] font-semibold text-[#14110c]" : "text-[#14110c] hover:bg-black/5 dark:text-white dark:hover:bg-white/10"}`}
      >
        {label}
      </Link>
    );
  };

  const button = (area: AdminArea) => {
    const here = currentIn(area);
    const open = openArea === area.id;
    return (
      <button
        type="button"
        onClick={() => setOpen(open ? null : area.id)}
        aria-expanded={open}
        aria-controls={`admin-menu-${area.id}`}
        className={`flex min-w-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold sm:px-4 ${
          here || open ? "bg-[var(--admin-gold)] text-[#14110c]" : "border border-white/40 text-white hover:bg-white/10"
        }`}
      >
        <span aria-hidden="true">{area.icon}</span>
        <span className="truncate">{here ? here.title : area.short}</span>
        <span aria-hidden="true" className={`text-xs transition-transform ${open ? "rotate-180" : ""}`}>
          ▼
        </span>
      </button>
    );
  };

  const [left, right] = ADMIN_AREAS;
  const menuArea = ADMIN_AREAS.find((a) => a.id === openArea);

  return (
    <div ref={box} className="relative">
      <div className="flex items-center justify-between gap-2">
        {button(left)}
        {pathname !== "/admin" && (
          <Link href="/admin" className="hidden flex-none rounded-full px-3 py-1.5 text-sm text-white/85 hover:bg-white/10 hover:text-white sm:block">
            🏠 Dashboard
          </Link>
        )}
        {button(right)}
      </div>
      {pathname !== "/admin" && (
        <Link href="/admin" className="mt-1 inline-block rounded-full px-1 text-xs text-white/80 hover:text-white sm:hidden">
          ← Dashboard
        </Link>
      )}

      {menuArea && (
        <nav
          id={`admin-menu-${menuArea.id}`}
          aria-label={menuArea.title}
          className={`absolute top-full z-50 mt-2 max-h-[70vh] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-black/10 bg-white p-2 shadow-xl dark:border-white/10 dark:bg-zinc-900 ${
            menuArea.id === right.id ? "right-0" : "left-0"
          }`}
        >
          <p className="px-3 pb-1 pt-1 text-sm font-bold text-[#14110c] dark:text-white">
            {menuArea.icon} {menuArea.title}
          </p>
          {link("/admin", "🏠 Dashboard")}
          {menuArea.groups.map((group) => (
            <div key={group.id} className="mt-2">
              <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-black/50 dark:text-white/50">
                <span aria-hidden="true">{group.icon} </span>
                {group.title}
              </p>
              <ul>
                {group.sections.map((s) => (
                  <li key={s.href}>{link(s.href, s.title)}</li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      )}
    </div>
  );
}
