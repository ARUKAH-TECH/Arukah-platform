"use client";

import { useEffect, useState } from "react";

const fmt = (d: Date) =>
  d.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Accra" });

/** Today's date and the time in Ghana, kept up to date (shown on every ZEC page, learners, teachers and admin). */
export function GhanaClock({ className = "" }: { className?: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className={`whitespace-nowrap tabular-nums ${className}`} aria-live="off" suppressHydrationWarning>
      🕒 {now ? fmt(now) : " "}
    </span>
  );
}
