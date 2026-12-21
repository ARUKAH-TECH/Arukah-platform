"use client";

import { usePathname, useRouter } from "next/navigation";

/** One drop-down for the whole portal: choose what to see (owner's request, 21 Dec 2026). */
export function PortalMenu({ value, options }: { value: string; options: { value: string; label: string }[] }) {
  const router = useRouter();
  const path = usePathname();
  return (
    <label className="block">
      <span className="sr-only">Choose what to see</span>
      <div className="relative">
        <select
          value={value}
          onChange={(e) => router.push(`${path}?view=${e.target.value}`, { scroll: false })}
          className="w-full appearance-none rounded-2xl border-2 border-[#0b4f9c] bg-white py-3.5 pl-4 pr-12 text-base font-bold text-[#06306b] shadow-sm outline-none focus:border-[#d4a017]"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#d4a017]" aria-hidden="true">
          ▼
        </span>
      </div>
    </label>
  );
}
