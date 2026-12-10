"use client";

import { useState } from "react";

/** A picture that opens full screen when tapped, with zoom buttons (pinch-zoom also works on phones). */
export function ZoomImage({ src, alt, caption, className = "" }: { src: string; alt: string; caption?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState(1);
  return (
    <figure className={className}>
      <button type="button" onClick={() => setOpen(true)} className="block w-full" aria-label={`Enlarge: ${alt}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="max-h-72 w-auto rounded-lg border border-black/10 bg-white" />
      </button>
      {caption && <figcaption className="mt-1 text-xs text-foreground/70">{caption}</figcaption>}
      {open && (
        <div role="dialog" aria-modal="true" aria-label={alt} className="fixed inset-0 z-50 flex flex-col bg-black/90">
          <div className="flex items-center justify-between gap-2 p-3 text-white">
            <span className="flex gap-2">
              <button type="button" onClick={() => setScale((x) => Math.max(1, x - 0.5))} className="rounded-full bg-white/20 px-4 py-2 text-lg font-bold" aria-label="Zoom out">
                −
              </button>
              <button type="button" onClick={() => setScale((x) => Math.min(5, x + 0.5))} className="rounded-full bg-white/20 px-4 py-2 text-lg font-bold" aria-label="Zoom in">
                +
              </button>
            </span>
            <button type="button" onClick={() => (setOpen(false), setScale(1))} className="rounded-full bg-white px-4 py-2 font-semibold text-black">
              Close ✕
            </button>
          </div>
          <div className="flex-1 overflow-auto" style={{ touchAction: "pan-x pan-y pinch-zoom" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={alt} style={{ width: `${scale * 100}%`, maxWidth: "none" }} className="mx-auto block h-auto bg-white" />
          </div>
          {caption && <p className="p-3 text-center text-sm text-white">{caption}</p>}
        </div>
      )}
    </figure>
  );
}
