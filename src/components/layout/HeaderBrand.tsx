"use client";

import { useEffect, useState } from "react";

// The name in the site header. In the festive season (owner, 26 Dec 2026) it reads
// ZIVARUKAH VENTURES with a small Christmas tree and a string of twinkling lights;
// from 16 January it goes back to the plain name. Lights stay still for "reduce motion".

type Season = "christmas" | "newyear" | null;

function seasonNow(d = new Date()): Season {
  const m = d.getUTCMonth();
  if (m === 11) return "christmas";
  if (m === 0 && d.getUTCDate() <= 15) return "newyear";
  return null;
}

const BULBS = ["#e11d48", "#f2b705", "#16a34a", "#2563eb", "#e11d48", "#f2b705", "#16a34a", "#a855f7", "#2563eb"];

function Tree() {
  return (
    <svg viewBox="0 0 32 40" className="h-9 w-7 shrink-0 drop-shadow-sm" aria-hidden="true">
      {/* Star */}
      <path className="zvb-star" d="M16 0.5l1.9 3.9 4.3.6-3.1 3 .7 4.3L16 10.3l-3.8 2 .7-4.3-3.1-3 4.3-.6z" fill="#f2b705" stroke="#b8860b" strokeWidth=".5" />
      {/* Three tiers */}
      <path d="M16 9 L24 19 H8 Z" fill="#16a34a" />
      <path d="M16 15 L27 27 H5 Z" fill="#15803d" />
      <path d="M16 21 L30 34 H2 Z" fill="#166534" />
      {/* Trunk */}
      <rect x="13.5" y="34" width="5" height="5" rx="1" fill="#7c4a1e" />
      {/* Ornaments */}
      {[
        [13, 17, "#e11d48"],
        [19, 18, "#f2b705"],
        [10, 25, "#2563eb"],
        [17, 24, "#e11d48"],
        [23, 26, "#f2b705"],
        [7, 32, "#f2b705"],
        [14, 31, "#a855f7"],
        [21, 32, "#2563eb"],
        [26, 32, "#e11d48"],
      ].map(([cx, cy, fill], i) => (
        <circle key={i} className="zvb-bulb" style={{ animationDelay: `${(i % 3) * 0.4}s` }} cx={cx} cy={cy} r="1.5" fill={fill as string} />
      ))}
    </svg>
  );
}

function Lights() {
  return (
    <svg viewBox="0 0 180 15" preserveAspectRatio="none" className="mt-0.5 h-3.5 w-0 min-w-full overflow-visible" aria-hidden="true">
      <path d="M0 2 Q 22.5 9 45 2 T 90 2 T 135 2 T 180 2" fill="none" stroke="#14532d" strokeWidth="1" />
      {BULBS.map((c, i) => {
        const x = 10 + i * 20;
        // Sit each bulb on the wire.
        const y = 2 + 5 * Math.abs(Math.sin((x / 45) * Math.PI));
        return (
          <g key={i}>
            <rect x={x - 1} y={y - 1.5} width="2" height="2" fill="#374151" />
            <ellipse className="zvb-bulb" style={{ animationDelay: `${(i % 2) * 0.6}s` }} cx={x} cy={y + 2.6} rx="2.2" ry="3" fill={c} />
          </g>
        );
      })}
    </svg>
  );
}

export function HeaderBrand() {
  const [season, setSeason] = useState<Season>(null);
  useEffect(() => setSeason(seasonNow()), []);

  if (!season) return <span className="text-lg font-bold tracking-tight">ZIVARUKAH</span>;

  return (
    <span className="flex items-center gap-1.5">
      <style>{`
        @keyframes zvb-twinkle { 0%, 100% { opacity: 1; filter: drop-shadow(0 0 2px currentColor) brightness(1.3) } 50% { opacity: .35; filter: none } }
        @keyframes zvb-glow { 0%, 100% { filter: drop-shadow(0 0 1px #f2b705) } 50% { filter: drop-shadow(0 0 4px #f2b705) } }
        .zvb-bulb { animation: zvb-twinkle 1.2s ease-in-out infinite }
        .zvb-star { animation: zvb-glow 1.8s ease-in-out infinite }
        @media (prefers-reduced-motion: reduce) { .zvb-bulb, .zvb-star { animation: none } }
      `}</style>
      {season === "christmas" && <Tree />}
      <span className="inline-flex w-max flex-col leading-none">
        <span className="bg-gradient-to-r from-[#b91c1c] via-[#b8860b] to-[#15803d] bg-clip-text text-lg font-extrabold tracking-tight text-transparent dark:from-[#f87171] dark:via-[#f2b705] dark:to-[#4ade80]">
          ZIVARUKAH
        </span>
        <span className="mt-0.5 text-[10px] font-bold tracking-[0.32em] text-[#8a6410] dark:text-[#f2b705]">VENTURES</span>
        <Lights />
      </span>
    </span>
  );
}
