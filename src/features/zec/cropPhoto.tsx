"use client";

import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

// Crop a picture before it is uploaded (owner, 12 Dec 2026): cut one diagram out of a photo of a whole page.
// Opens over the page; drag the box to move it, drag a corner to resize it. Works with a finger or a mouse.

type Box = { x: number; y: number; w: number; h: number };
type Mode = "move" | "nw" | "ne" | "sw" | "se";
const MIN = 40;

function Cropper({ file, title, onDone }: { file: File; title: string; onDone: (f: File | null) => void }) {
  const url = useRef(URL.createObjectURL(file)).current;
  const img = useRef<HTMLImageElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [box, setBox] = useState<Box>({ x: 0, y: 0, w: 0, h: 0 });
  const drag = useRef<{ mode: Mode; px: number; py: number; start: Box } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  function loaded() {
    const el = img.current!;
    const maxW = Math.min(window.innerWidth - 32, 640);
    const maxH = window.innerHeight - 220;
    const scale = Math.min(1, maxW / el.naturalWidth, maxH / el.naturalHeight);
    const w = Math.round(el.naturalWidth * scale);
    const h = Math.round(el.naturalHeight * scale);
    setSize({ w, h });
    setBox({ x: Math.round(w * 0.1), y: Math.round(h * 0.1), w: Math.round(w * 0.8), h: Math.round(h * 0.8) });
  }

  useEffect(() => {
    if (!size) return;
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      e.preventDefault();
      const dx = e.clientX - d.px;
      const dy = e.clientY - d.py;
      const s = d.start;
      let { x, y, w, h } = s;
      if (d.mode === "move") {
        x = Math.min(Math.max(0, s.x + dx), size.w - s.w);
        y = Math.min(Math.max(0, s.y + dy), size.h - s.h);
      } else {
        if (d.mode.includes("w")) {
          x = Math.min(Math.max(0, s.x + dx), s.x + s.w - MIN);
          w = s.x + s.w - x;
        } else w = Math.min(Math.max(MIN, s.w + dx), size.w - s.x);
        if (d.mode.includes("n")) {
          y = Math.min(Math.max(0, s.y + dy), s.y + s.h - MIN);
          h = s.y + s.h - y;
        } else h = Math.min(Math.max(MIN, s.h + dy), size.h - s.y);
      }
      setBox({ x, y, w, h });
    };
    const up = () => (drag.current = null);
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [size]);

  const start = (mode: Mode) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    drag.current = { mode, px: e.clientX, py: e.clientY, start: box };
  };

  async function crop() {
    const el = img.current;
    if (!el || !size) return;
    setBusy(true);
    const k = el.naturalWidth / size.w;
    const sw = Math.round(box.w * k);
    const sh = Math.round(box.h * k);
    const canvas = document.createElement("canvas");
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, sw, sh);
    ctx.drawImage(el, Math.round(box.x * k), Math.round(box.y * k), sw, sh, 0, 0, sw, sh);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
    onDone(blob ? new File([blob], file.name.replace(/\.[a-z0-9]+$/i, "") + "-cropped.jpg", { type: "image/jpeg" }) : file);
  }

  const handle = "absolute h-7 w-7 rounded-full border-2 border-white bg-[#f2b705] shadow";
  return (
    <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center gap-3 bg-black/85 p-4 text-white" role="dialog" aria-modal="true" aria-label="Crop the picture">
      <p className="text-center text-sm font-semibold">{title}</p>
      <p className="-mt-2 text-center text-xs opacity-80">Drag the box to the part you want. Drag a yellow corner to make it bigger or smaller.</p>
      <div className="relative select-none" style={size ? { width: size.w, height: size.h, touchAction: "none" } : undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={img} src={url} alt="Picture to crop" onLoad={loaded} draggable={false} style={size ? { width: size.w, height: size.h } : { maxWidth: "90vw", maxHeight: "60vh" }} />
        {size && (
          <>
            {/* Dark outside the box */}
            <div className="pointer-events-none absolute bg-black/55" style={{ left: 0, top: 0, width: size.w, height: box.y }} />
            <div className="pointer-events-none absolute bg-black/55" style={{ left: 0, top: box.y + box.h, width: size.w, height: size.h - box.y - box.h }} />
            <div className="pointer-events-none absolute bg-black/55" style={{ left: 0, top: box.y, width: box.x, height: box.h }} />
            <div className="pointer-events-none absolute bg-black/55" style={{ left: box.x + box.w, top: box.y, width: size.w - box.x - box.w, height: box.h }} />
            <div onPointerDown={start("move")} className="absolute cursor-move border-2 border-dashed border-white" style={{ left: box.x, top: box.y, width: box.w, height: box.h, touchAction: "none" }}>
              <span onPointerDown={start("nw")} className={handle} style={{ left: -14, top: -14, touchAction: "none" }} />
              <span onPointerDown={start("ne")} className={handle} style={{ right: -14, top: -14, touchAction: "none" }} />
              <span onPointerDown={start("sw")} className={handle} style={{ left: -14, bottom: -14, touchAction: "none" }} />
              <span onPointerDown={start("se")} className={handle} style={{ right: -14, bottom: -14, touchAction: "none" }} />
            </div>
          </>
        )}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" disabled={busy} onClick={() => void crop()} className="rounded-full bg-[#f2b705] px-5 py-2.5 font-semibold text-black">
          ✂️ Crop
        </button>
        <button type="button" disabled={busy} onClick={() => onDone(file)} className="rounded-full bg-white px-5 py-2.5 font-semibold text-[#0b3d91]">
          Use the whole picture
        </button>
        <button type="button" disabled={busy} onClick={() => onDone(null)} className="rounded-full border border-white px-5 py-2.5 font-semibold">
          Cancel
        </button>
      </div>
    </div>
  );
}

/** Shows the cropper over the page. Resolves with the cropped picture, the whole picture, or null (cancelled). */
export function cropPhoto(file: File, title = "Crop the picture"): Promise<File | null> {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    root.render(
      <Cropper
        file={file}
        title={title}
        onDone={(f) => {
          root.unmount();
          host.remove();
          resolve(f);
        }}
      />,
    );
  });
}
