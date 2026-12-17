"use client";

import Link from "next/link";
import { useState } from "react";
import { ADMIN_AREAS, type AdminArea } from "@/features/admin/sections";

/**
 * The two dashboards: Education & Ministry on the left, Business on the right.
 * Tap one to drop down its sections (full width under both, so it reads well on a phone).
 */
export function DashboardAreas({ counts }: { counts: Record<string, number> }) {
  const [open, setOpen] = useState<AdminArea["id"] | null>(null);
  const due = (area: AdminArea) => area.groups.flatMap((g) => g.sections).reduce((n, s) => n + (counts[s.href] ?? 0), 0);
  const area = ADMIN_AREAS.find((a) => a.id === open);

  return (
    <div className="mt-6">
      <div className="grid grid-cols-2 gap-3">
        {ADMIN_AREAS.map((a) => {
          const isOpen = open === a.id;
          const n = due(a);
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => setOpen(isOpen ? null : a.id)}
              aria-expanded={isOpen}
              aria-controls="dashboard-area"
              className={`flex flex-col items-start gap-1 rounded-2xl border p-4 text-left transition ${
                isOpen
                  ? "border-[var(--admin-gold,#e3a82a)] bg-[var(--admin-gold,#e3a82a)] text-[#14110c] shadow-md"
                  : "border-black/10 bg-white hover:border-[var(--admin-gold,#e3a82a)] dark:border-white/10 dark:bg-zinc-900"
              }`}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="text-2xl" aria-hidden="true">
                  {a.icon}
                </span>
                <span aria-hidden="true" className={`text-xs transition-transform ${isOpen ? "rotate-180" : "opacity-50"}`}>
                  ▼
                </span>
              </span>
              <span className="font-semibold leading-5">{a.title}</span>
              <span className={`text-xs ${isOpen ? "text-[#14110c]/75" : "text-foreground/60"}`}>
                {a.groups.map((g) => g.title).join(", ")}
              </span>
              {n > 0 && (
                <span className="mt-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">{n} new</span>
              )}
            </button>
          );
        })}
      </div>

      {area && (
        <div id="dashboard-area" className="mt-3 rounded-2xl border border-black/10 bg-white p-3 dark:border-white/10 dark:bg-zinc-900">
          <p className="px-3 pt-1 font-semibold">
            {area.icon} {area.title}
          </p>
          <div className="mt-2 flex flex-col gap-4">
            {area.groups.map((group) => (
              <section key={group.id} aria-label={group.title}>
                <h2 className="px-3 pt-1 text-xs font-semibold uppercase tracking-wide text-foreground/60">
                  <span aria-hidden="true">{group.icon} </span>
                  {group.title}
                </h2>
                <ul className="mt-1 flex flex-col">
                  {group.sections.map((section) => (
                    <li key={section.href}>
                      <Link href={section.href} className="flex items-center gap-3 rounded-xl p-3 hover:bg-black/5 dark:hover:bg-white/5">
                        <span className="flex-1">
                          <span className="block text-sm font-semibold">
                            {section.title}
                            {counts[section.href] ? (
                              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                                {counts[section.href]} new
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 block text-xs leading-5 text-foreground/60">{section.description}</span>
                        </span>
                        <span aria-hidden="true" className="text-foreground/40">
                          →
                        </span>
                      </Link>
                    </li>
                  ))}
                  {group.upcoming?.map((name) => (
                    <li key={name} className="mx-3 mt-1 rounded-xl border border-dashed border-black/15 p-3 dark:border-white/15">
                      <span className="block text-sm font-semibold">{name}</span>
                      <span className="block text-xs text-foreground/60">Coming in a later phase</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
