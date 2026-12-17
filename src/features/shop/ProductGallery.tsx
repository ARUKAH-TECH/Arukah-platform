"use client";

import { useState } from "react";
import { ImageSlot } from "@/features/shop/ui";

/** Big photo with small photos to tap underneath. Shows a "photo coming soon" frame when there is none. */
export function ProductGallery({ photos, name, icon }: { photos: { url: string }[]; name: string; icon?: string }) {
  const [index, setIndex] = useState(0);
  const current = photos[index] ?? photos[0];
  return (
    <div>
      <div className="aspect-square overflow-hidden rounded-3xl border border-[#e7dccb] bg-[#fffdf8] sm:aspect-[4/5]">
        <ImageSlot src={current?.url} alt={name} icon={icon} rounded="rounded-3xl" priority />
      </div>
      {photos.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {photos.map((photo, i) => (
            <li key={photo.url} className="flex-none">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show photo ${i + 1}`}
                className={`block h-16 w-16 overflow-hidden rounded-xl border-2 ${i === index ? "border-[#b8893b]" : "border-transparent opacity-70"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.url} alt="" className="h-full w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
