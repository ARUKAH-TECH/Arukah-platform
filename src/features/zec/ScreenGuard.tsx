"use client";

import { useEffect, useState, type ReactNode } from "react";

// Websites cannot stop phone screenshots (Android and iPhone allow them for
// every web page). This layer does what a web page can do:
//  1. Watermark: the learner's ZEC ID and the time across the whole page, so any
//     screenshot or photo that is shared shows whose it was.
//  2. Hides the page while the browser is not in front (switching apps, pulling
//     down the notification shade, a computer's snipping tool taking focus).
//  3. Computer screenshot keys (Print Screen, Windows+Shift+S, Cmd+Shift+3/4/5)
//     hide the page and are recorded as evidence.
//  4. No copying, selecting, long-press saving, dragging or printing.

export function ScreenGuard({ label, attemptId, children }: { label: string; attemptId?: string; children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  const [stamp, setStamp] = useState("");

  useEffect(() => {
    const tick = () =>
      setStamp(new Date().toLocaleString("en-GB", { day: "numeric", month: "short", hour12: true, hour: "numeric", minute: "2-digit", timeZone: "Africa/Accra" }));
    tick();
    const t = setInterval(tick, 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const record = () => {
      if (attemptId) void fetch("/api/zec/event", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ attemptId, kind: "screenshot" }) }).catch(() => {});
    };
    const hide = () => setHidden(true);
    const show = () => setHidden(false);
    const onVis = () => (document.visibilityState === "hidden" ? hide() : show());
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const shot = k === "printscreen" || (e.shiftKey && (e.metaKey || e.ctrlKey) && ["s", "3", "4", "5"].includes(k)) || ((e.metaKey || e.ctrlKey) && k === "p");
      if (!shot) return;
      e.preventDefault();
      hide();
      record();
      // Replace whatever a Print Screen key just copied.
      void navigator.clipboard?.writeText("Screenshots are not allowed on ZIVA EXAMINATION CONSULT.").catch(() => {});
      setTimeout(show, 1500);
    };
    window.addEventListener("blur", hide);
    window.addEventListener("focus", show);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    return () => {
      window.removeEventListener("blur", hide);
      window.removeEventListener("focus", show);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
    };
  }, [attemptId]);

  const mark = `${label} · ${stamp} · ZEC`;
  return (
    <div
      className="relative select-none [-webkit-touch-callout:none]"
      onCopy={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      <style>{`@media print { body * { visibility: hidden !important; } body::after { content: "Printing is not allowed on ZIVA EXAMINATION CONSULT."; visibility: visible; } } .zec-guard img { -webkit-user-drag: none; pointer-events: none; }`}</style>
      <div className="zec-guard">{children}</div>
      {/* Watermark over everything, never blocking taps: the ZIVA logo and the learner's ZEC ID. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
        <div className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: "url(/branding/ziva/ziva-logo.jpg)", backgroundSize: "160px auto", backgroundRepeat: "repeat", backgroundPosition: "center" }} />
        <div className="absolute -inset-1/2 flex rotate-[-24deg] flex-wrap content-start gap-x-16 gap-y-20 opacity-[0.09] dark:opacity-[0.12]">
          {Array.from({ length: 160 }, (_, i) => (
            <span key={i} className="whitespace-nowrap font-mono text-sm font-bold text-black dark:text-white">
              {mark}
            </span>
          ))}
        </div>
      </div>
      {hidden && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-[#0b3d91] p-6 text-center text-white">
          <p className="text-4xl" aria-hidden="true">
            🔒
          </p>
          <p className="text-lg font-bold">Hidden while you are away from this page</p>
          <p className="text-sm opacity-90">Screenshots and copies are not allowed. Tap here to continue.</p>
        </div>
      )}
    </div>
  );
}
