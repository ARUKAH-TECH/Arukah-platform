"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { FOUNDER } from "@/config/founder";

// Seasonal welcome (owner, 14 Dec 2026): Christmas motion and greetings until 31 December,
// New Year motion from 1 to 15 January, then nothing. Shown across every app (website, ZEC, Bible,
// Literacy, ZIVA classes, Footwear, Tech, Ministry, admin), each greeting in that app's own name.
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
  if (path.startsWith("/footwear")) return "ZIVARUKAH Footwear";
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

  if (!now?.season || blocked || (!open && !motion)) return null;
  const xmas = now.season === "christmas";
  const name = nameFor(path);
  // On the main zivarukah.com pages (and the Ministry) the greeting comes from the founder, with his photo.
  const personal = name === "ZIVARUKAH" || name === "the ZIVARUKAH Ministry";
  const newYear = xmas ? now.year + 1 : now.year;
  const icons = xmas ? ["❄", "❅", "❆", "❄", "⭐", "🎄", "❄", "🎁"] : ["✨", "🎉", "🎊", "✨", "⭐", "🎆", "✨", "🎇"];
  const confetti = ["#f2b705", "#e11d48", "#16a34a", "#2563eb", "#ffffff", "#a855f7"];

  return (
    <>
      <style>{`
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
          className="fixed left-1/2 top-3 z-[95] w-[min(92vw,440px)] rounded-2xl border-2 border-[#f2b705] px-4 py-3 text-white"
          style={{
            background: xmas ? "linear-gradient(135deg,#7f1d1d,#b91c1c 55%,#14532d)" : "linear-gradient(135deg,#0b3d91,#1e3a8a 60%,#312e81)",
            animation: "zv-pop .5s ease-out both, zv-glow 2.5s ease-in-out .5s infinite",
          }}
        >
          <div className="flex items-start gap-3">
            {personal ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={FOUNDER.photo.src}
                alt={FOUNDER.name}
                width={64}
                height={80}
                className="h-20 w-16 shrink-0 rounded-xl border-2 border-[#f2b705] bg-white object-cover object-top"
              />
            ) : (
              <span className="text-3xl" aria-hidden="true">
                {xmas ? "🎄" : "🎆"}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="font-bold leading-tight">{xmas ? "Merry Christmas!" : `Happy New Year ${newYear}!`}</p>
              <p className="mt-1 text-sm leading-snug text-white/90">
                {personal
                  ? xmas
                    ? `May the light of Christ fill your home with joy, peace and total restoration. Wishing you a blessed Christmas and a prosperous New Year ${newYear}.`
                    : `May ${newYear} be your year of God's light and total restoration: good health, success and abundant blessings.`
                  : xmas
                    ? `Season's greetings from ${name}. Wishing you joy, peace and God's blessings this Christmas and a prosperous New Year ${newYear}.`
                    : `Warm wishes from ${name}. May ${newYear} bring you good health, success and God's abundant blessings.`}
              </p>
              {personal && <p className="mt-1 text-xs font-semibold text-[#f2b705]">{FOUNDER.name}, Founder, ZIVARUKAH</p>}
            </div>
            <button type="button" onClick={() => (setOpen(false), setMotion(false))} aria-label="Close the greeting" className="-mr-1 -mt-1 rounded-full px-2 text-xl leading-none text-white/80 hover:text-white">
              ×
            </button>
          </div>
        </div>
      )}
    </>
  );
}
