"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Shows a fixed-width page (the A4 report card) shrunk to fit a phone screen, without sideways scrolling. */
export function FitToWidth({ width, children }: { width: number; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState<number | undefined>(undefined);

  useEffect(() => {
    const fit = () => {
      const w = outer.current?.clientWidth ?? width;
      const s = Math.min(1, w / width);
      setScale(s);
      setHeight((inner.current?.offsetHeight ?? 0) * s);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [width]);

  return (
    <div ref={outer} className="w-full overflow-hidden print:overflow-visible" style={{ height }}>
      <div ref={inner} style={{ width, transform: `scale(${scale})`, transformOrigin: "top left" }} className="print:![transform:none]">
        {children}
      </div>
    </div>
  );
}

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="rounded-full bg-[#0d2a5c] px-5 py-2.5 text-sm font-bold text-white">
      🖨️ Print or save as PDF
    </button>
  );
}
