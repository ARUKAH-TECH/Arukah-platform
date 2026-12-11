"use client";

import { useEffect, useState } from "react";

/** Live countdown to the start of BECE (days, hours, minutes, seconds). Hidden once BECE has started. */
export function BeceCountdown({ target, label = "BECE 2027", compact = false }: { target: string; label?: string; compact?: boolean }) {
  const end = Date.parse(target);
  const [ms, setMs] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setMs(end - Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [end]);
  if (ms !== null && ms <= 0) return null;
  const left = ms ?? end - Date.parse("2026-01-01");
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left % 86_400_000) / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  const s = Math.floor((left % 60_000) / 1000);
  const when = new Date(end).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Accra" });
  if (compact)
    return (
      <p className="rounded-xl bg-[#0b3d91] px-4 py-2 text-sm font-semibold text-white" suppressHydrationWarning>
        ⏳ {ms === null ? "…" : `${d} days`} to {label} ({when})
      </p>
    );
  return (
    <section className="rounded-3xl bg-gradient-to-br from-[#7a1f1f] via-[#b3261e] to-[#e0582b] p-5 text-white shadow-lg" aria-label={`Countdown to ${label}`}>
      <p className="text-sm font-semibold tracking-wide opacity-90">⏳ COUNTDOWN TO {label.toUpperCase()}</p>
      <div className="mt-3 grid grid-cols-4 gap-2 text-center" suppressHydrationWarning>
        {(
          [
            [d, "days"],
            [h, "hours"],
            [m, "minutes"],
            [s, "seconds"],
          ] as const
        ).map(([v, l]) => (
          <div key={l} className="rounded-2xl bg-white/15 py-2">
            <p className="text-2xl font-bold tabular-nums sm:text-3xl">{ms === null ? "–" : v}</p>
            <p className="text-[11px] opacity-90">{l}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm">
        BECE starts on <strong>{when}</strong>. Every exam and every practice session now counts. You can do it! 💪
      </p>
    </section>
  );
}
