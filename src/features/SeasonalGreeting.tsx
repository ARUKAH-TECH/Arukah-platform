"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { FOUNDER } from "@/config/founder";

// Seasonal welcome (owner, 14 Dec 2026): Christmas motion and greetings until 31 December,
// New Year motion from 1 to 15 January, then nothing. Shown across every app (website, ZEC, Bible,
// Literacy, ZIVA classes, ARUKAH CLASSIC, Tech, Ministry, admin), each greeting in that app's own name.
// It never appears inside an examination, never blocks taps, and respects "reduce motion".

type Season = "christmas" | "newyear" | null;

/** Ghana time is UTC all year. */
function seasonNow(d = new Date()): { season: Season; year: number } {
  const m = d.getUTCMonth(); // 0 = Jan
  const day = d.getUTCDate();
  if (m === 11) return { season: "christmas", year: d.getUTCFullYear() };
  if (m === 0 && day <= 15) return { season: "newyear", year: d.getUTCFullYear() };
  return { season: null, year: d.getUTCFullYear() };
}

function nameFor(path: string): string {
  if (path.startsWith("/zec") || path.startsWith("/join") || path.startsWith("/login")) return "ZIVA EXAMINATION CONSULT";
  if (path.startsWith("/bible")) return "the ZIVARUKAH Bible family";
  if (path.startsWith("/literacy")) return "ZIVA Literacy";
  if (path.startsWith("/ziva")) return "ZIVA Online and Special Classes";
  if (path.startsWith("/classic")) return "ARUKAH CLASSIC";
  if (path.startsWith("/tech")) return "ARUKAH TECH";
  if (path.startsWith("/ministry")) return "the ZIVARUKAH Ministry";
  return "ZIVARUKAH";
}

const area = (path: string) => (path.split("/")[1] || "home").replace(/[^a-z]/g, "") || "home";

export function SeasonalGreeting() {
  const path = usePathname() ?? "/";
  const [now, setNow] = useState<ReturnType<typeof seasonNow> | null>(null);
  const [open, setOpen] = useState(false);
  const [motion, setMotion] = useState(false);

  // No greeting in the examination room, in printouts of API routes, or on the result slip.
  const blocked = /^\/zec\/exam\/|^\/api\/|^\/q\//.test(path);

  useEffect(() => {
    const s = seasonNow();
    setNow(s);
    if (!s.season || blocked) return;
    const key = `zivarukah-season-${s.season}-${s.year}-${area(path)}`;
    let seen = false;
    try {
      seen = sessionStorage.getItem(key) === "1";
      sessionStorage.setItem(key, "1");
    } catch {
      /* storage may be unavailable: show it */
    }
    if (seen) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    setOpen(true);
    setMotion(!reduce);
    const a = setTimeout(() => setMotion(false), 11000);
    const b = setTimeout(() => setOpen(false), 14000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
    // Once per app area per visit: moving from the homepage to ZEC greets again in ZEC's name.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area(path), blocked]);

  const pieces = useMemo(
    () =>
      Array.from({ length: 42 }, (_, i) => ({
        left: (i * 37) % 100,
        delay: ((i * 53) % 60) / 10,
        dur: 6 + ((i * 29) % 50) / 10,
        size: 12 + ((i * 17) % 16),
        sway: (i % 2 ? 1 : -1) * (10 + ((i * 13) % 30)),
        i,
      })),
    [],
  );

  if (!now?.season || blocked) return null;
  const xmas = now.season === "christmas";
  const name = nameFor(path);
  // On the main zivarukah.com pages (and the Ministry) the greeting comes from the founder, with his photo.
  const personal = name === "ZIVARUKAH" || name === "the ZIVARUKAH Ministry";
  const newYear = xmas ? now.year + 1 : now.year;
  const icons = xmas ? ["❄", "❅", "❆", "❄", "⭐", "🎄", "❄", "🎁"] : ["✨", "🎉", "🎊", "✨", "⭐", "🎆", "✨", "🎇"];
  const confetti = ["#f2b705", "#e11d48", "#16a34a", "#2563eb", "#ffffff", "#a855f7"];

  // The festive frame stays all season on every page (not only with the greeting).
  const stripe = xmas
    ? "linear-gradient(45deg, #c81d25 0 12.5%, #ffffff 12.5% 25%, #15803d 25% 37.5%, #ffffff 37.5% 50%, #c81d25 50% 62.5%, #ffffff 62.5% 75%, #15803d 75% 87.5%, #ffffff 87.5% 100%)"
    : "linear-gradient(45deg, #f2b705 0 12.5%, #0b3d91 12.5% 25%, #ffffff 25% 31%, #0b3d91 31% 50%, #f2b705 50% 62.5%, #0b3d91 62.5% 75%, #ffffff 75% 81%, #0b3d91 81% 100%)";
  const bulbs = xmas
    ? "radial-gradient(circle at 10px 9px, #f2b705 0 3px, transparent 4px), radial-gradient(circle at 30px 11px, #e11d48 0 3px, transparent 4px), radial-gradient(circle at 50px 9px, #22c55e 0 3px, transparent 4px), radial-gradient(circle at 70px 11px, #3b82f6 0 3px, transparent 4px)"
    : "radial-gradient(circle at 10px 9px, #f2b705 0 3px, transparent 4px), radial-gradient(circle at 30px 11px, #ffffff 0 2px, transparent 3px), radial-gradient(circle at 50px 9px, #a855f7 0 3px, transparent 4px), radial-gradient(circle at 70px 11px, #f2b705 0 2px, transparent 3px)";
  const frame = (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[80] print:hidden">
      {/* Top: a garland with twinkling lights */}
      <div
        className="zv-edge absolute inset-x-0 top-0 h-[14px]"
        style={{
          background: `${bulbs}, ${xmas ? "linear-gradient(#14532d, #166534)" : "linear-gradient(#0b3d91, #1e3a8a)"}`,
          backgroundSize: "80px 14px, 80px 14px, 80px 14px, 80px 14px, 100% 100%",
          animation: "zv-chase 3s linear infinite, zv-twinkle 1.2s steps(2) infinite",
          boxShadow: "0 2px 6px rgba(0,0,0,.25)",
        }}
      />
      {/* Sides and bottom: candy-cane (Christmas) or gold-and-navy (New Year) stripes */}
      {/* The stripes travel round the screen (down the left, along the bottom, up the right) and glow. */}
      <div className="zv-edge absolute bottom-0 left-0 top-[14px] w-[5px]" style={{ backgroundImage: stripe, backgroundSize: "40px 40px", animation: "zv-down 1.4s linear infinite, zv-shine 2.4s ease-in-out infinite" }} />
      <div className="zv-edge absolute bottom-0 right-0 top-[14px] w-[5px]" style={{ backgroundImage: stripe, backgroundSize: "40px 40px", animation: "zv-up 1.4s linear infinite, zv-shine 2.4s ease-in-out infinite" }} />
      <div className="zv-edge absolute inset-x-0 bottom-0 h-[5px]" style={{ backgroundImage: stripe, backgroundSize: "40px 40px", animation: "zv-right 1.4s linear infinite, zv-shine 2.4s ease-in-out infinite" }} />
    </div>
  );

  return (
    <>
      {frame}
      <style>{`
        @keyframes zv-twinkle { 0% { filter: brightness(1) } 100% { filter: brightness(1.45) saturate(1.3) } }
        @keyframes zv-chase { from { background-position: 0 0, 0 0, 0 0, 0 0, 0 0 } to { background-position: 80px 0, 80px 0, 80px 0, 80px 0, 0 0 } }
        @keyframes zv-down { from { background-position: 0 0 } to { background-position: 0 40px } }
        @keyframes zv-up { from { background-position: 0 40px } to { background-position: 0 0 } }
        @keyframes zv-right { from { background-position: 0 0 } to { background-position: 40px 0 } }
        @keyframes zv-shine { 0%, 100% { box-shadow: 0 0 4px rgba(242,183,5,.5); filter: brightness(1) } 50% { box-shadow: 0 0 12px rgba(242,183,5,.95); filter: brightness(1.25) } }
        @media (prefers-reduced-motion: reduce) { .zv-edge, .zv-edge * { animation: none !important } }
        @keyframes zv-fall { 0% { transform: translate3d(0,-12vh,0) rotate(0deg); opacity: 0 } 8% { opacity: 1 } 100% { transform: translate3d(var(--sway),112vh,0) rotate(300deg); opacity: .9 } }
        @keyframes zv-pop { 0% { transform: translate(-50%,-30px) scale(.9); opacity: 0 } 100% { transform: translate(-50%,0) scale(1); opacity: 1 } }
        @keyframes zv-glow { 0%,100% { box-shadow: 0 10px 40px rgba(242,183,5,.35) } 50% { box-shadow: 0 10px 50px rgba(242,183,5,.7) } }
        @keyframes zv-burst { 0% { transform: scale(.1); opacity: 1 } 80% { opacity: .9 } 100% { transform: scale(1.6); opacity: 0 } }
      `}</style>

      {motion && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[90] overflow-hidden">
          {pieces.map((p) =>
            xmas || p.i % 3 ? (
              <span
                key={p.i}
                className="absolute top-0 select-none"
                style={
                  {
                    left: `${p.left}%`,
                    fontSize: p.size,
                    color: xmas ? "#bfdbfe" : undefined,
                    textShadow: xmas ? "0 0 2px #0b3d91, 0 0 8px rgba(11,61,145,.6)" : undefined,
                    animation: `zv-fall ${p.dur}s linear ${p.delay}s both`,
                    "--sway": `${p.sway}px`,
                  } as React.CSSProperties
                }
              >
                {xmas || p.i % 4 ? icons[p.i % icons.length] : ""}
                {!xmas && p.i % 4 === 0 && (
                  <span className="inline-block h-3 w-2 rounded-sm" style={{ background: confetti[p.i % confetti.length] }} />
                )}
              </span>
            ) : (
              <span
                key={p.i}
                className="absolute rounded-full"
                style={{
                  left: `${p.left}%`,
                  top: `${10 + ((p.i * 23) % 50)}%`,
                  width: 120,
                  height: 120,
                  background: `radial-gradient(circle, ${confetti[p.i % confetti.length]} 0 6%, transparent 7% 30%, ${confetti[(p.i + 2) % confetti.length]} 31% 34%, transparent 35%)`,
                  animation: `zv-burst 1.6s ease-out ${p.delay}s both`,
                }}
              />
            ),
          )}
        </div>
      )}

      {open && (
        <div
          role="status"
          className="fixed left-1/2 top-3 z-[95] w-[min(94vw,500px)] overflow-hidden rounded-3xl border-2 border-[#f2b705] text-white"
          style={{
            // A Christmas night (or New Year night) scene: deep sky, glowing lights, snow on the ground.
            background: xmas
              ? "radial-gradient(circle at 18% 22%, rgba(255,215,90,.55) 0 3px, transparent 4px), radial-gradient(circle at 62% 12%, rgba(255,255,255,.8) 0 2px, transparent 3px), radial-gradient(circle at 82% 30%, rgba(255,120,120,.6) 0 3px, transparent 4px), radial-gradient(circle at 40% 8%, rgba(160,255,170,.6) 0 2px, transparent 3px), radial-gradient(ellipse 140% 34% at 50% 104%, #f8fafc 0 58%, #dbeafe 59% 62%, transparent 63%), radial-gradient(circle at 70% 0%, rgba(242,183,5,.35), transparent 45%), linear-gradient(170deg, #0b2a4a 0%, #0f3d2e 55%, #7f1d1d 100%)"
              : "radial-gradient(circle at 15% 25%, rgba(255,215,90,.7) 0 3px, transparent 4px), radial-gradient(circle at 75% 15%, rgba(255,255,255,.9) 0 2px, transparent 3px), radial-gradient(circle at 55% 35%, rgba(168,85,247,.7) 0 3px, transparent 4px), radial-gradient(circle at 85% 60%, rgba(37,99,235,.7) 0 3px, transparent 4px), radial-gradient(circle at 30% 0%, rgba(242,183,5,.4), transparent 50%), linear-gradient(165deg, #060b2e 0%, #0b3d91 55%, #312e81 100%)",
            animation: "zv-pop .5s ease-out both, zv-glow 2.5s ease-in-out .5s infinite",
          }}
        >
          {/* A string of lights along the top */}
          <div aria-hidden="true" className="flex justify-around px-3 pt-1 text-sm leading-none">
            {Array.from({ length: 9 }, (_, k) => (
              <span key={k} style={{ color: confetti[k % confetti.length], textShadow: `0 0 6px ${confetti[k % confetti.length]}` }}>
                ●
              </span>
            ))}
          </div>
          <div className="relative flex min-h-[200px]">
            {personal ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src="/branding/founder/shepherd-justice-sarpong-oduro-cutout.webp"
                alt={FOUNDER.name}
                className="pointer-events-none absolute bottom-0 left-1 h-[190px] w-auto select-none drop-shadow-[0_6px_12px_rgba(0,0,0,.5)]"
              />
            ) : (
              <span aria-hidden="true" className="absolute bottom-1 left-2 text-[84px] leading-none drop-shadow-[0_4px_10px_rgba(0,0,0,.45)]">
                {xmas ? "🎄" : "🎉"}
              </span>
            )}
            <div className={`relative flex-1 py-2 pr-3 ${personal ? "pl-[132px]" : "pl-[104px]"}`}>
              <p className="text-lg font-extrabold leading-tight drop-shadow">{xmas ? "Merry Christmas!" : `Happy New Year ${newYear}!`}</p>
              <p className="mt-1 text-[13px] leading-snug text-white/95 drop-shadow">
                {xmas
                  ? personal
                    ? "May the light of Christ fill your home with joy, peace and total restoration."
                    : `Season's greetings from ${name}. Wishing you joy, peace and God's blessings this Christmas.`
                  : personal
                    ? "May God's light restore and speed up every good thing in your life this year."
                    : `Warm wishes from ${name} for a blessed ${newYear}.`}
              </p>
              <p className="mt-2 text-[13px] font-extrabold uppercase leading-tight tracking-wide text-[#f2b705] drop-shadow">
                {newYear}: My Year of Divine Speed
              </p>
              <p className="text-[11px] italic leading-snug text-white/85">through the restoration of the light in my life</p>
              {personal && <p className="mt-2 pr-16 text-[11px] font-semibold leading-tight text-white">{FOUNDER.name}, Founder, ZIVARUKAH</p>}
            </div>
            {personal && (
              <span aria-hidden="true" className="absolute bottom-0 right-1 text-[78px] leading-none drop-shadow-[0_4px_10px_rgba(0,0,0,.45)]">
                {xmas ? "🎄" : "🎉"}
              </span>
            )}
            <button
              type="button"
              onClick={() => (setOpen(false), setMotion(false))}
              aria-label="Close the greeting"
              className="absolute right-2 top-0 rounded-full bg-black/25 px-2 text-xl leading-tight text-white/90 hover:text-white"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </>
  );
}
