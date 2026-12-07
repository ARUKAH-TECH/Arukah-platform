"use client";

import { useEffect, useState } from "react";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

/** Registers the ZEC app (offline notice only; no learner data is kept on the phone). */
export function ZecAppSetup() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/zec-sw.js", { scope: "/zec" }).catch(() => {});
    const onPrompt = (e: Event) => {
      e.preventDefault();
      deferred = e as InstallPromptEvent;
      listeners.forEach((l) => l());
    };
    const onInstalled = () => {
      deferred = null;
      listeners.forEach((l) => l());
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}

/** "Install ZEC on this phone", shown when the browser allows it. */
export function InstallZec() {
  const [can, setCan] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    const update = () => setCan(Boolean(deferred));
    update();
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    setIos(/iPhone|iPad|iPod/i.test(navigator.userAgent));
    listeners.add(update);
    return () => {
      listeners.delete(update);
    };
  }, []);
  if (installed || (!can && !ios)) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-black/10 bg-white p-4 text-sm dark:border-white/10 dark:bg-zinc-900">
      <span aria-hidden="true" className="text-2xl">
        📲
      </span>
      <span className="flex-1">Install ZEC on this phone or computer for quick access.</span>
      {can ? (
        <button
          onClick={async () => {
            await deferred?.prompt();
            deferred = null;
            setCan(false);
          }}
          className="rounded-full bg-[#0b3d91] px-4 py-2 font-semibold text-white"
        >
          Install
        </button>
      ) : (
        <span className="text-xs text-foreground/70">On iPhone: tap Share, then &quot;Add to Home Screen&quot;.</span>
      )}
    </div>
  );
}
