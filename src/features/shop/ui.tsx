import Link from "next/link";
import type { ReactNode } from "react";
import { formatCedis, SHOP_SECTIONS } from "@/config/shop";
import type { PublicProduct } from "@/db/shop";

// Shared pieces of the ARUKAH CLASSIC look: espresso brown, gold and cream.

export const GOLD = "#b8893b";

/** A picture, or an elegant "photo coming soon" frame until the owner adds one. */
export function ImageSlot({
  src,
  alt,
  icon,
  label = "Photo coming soon",
  className = "",
  rounded = "rounded-2xl",
  priority = false,
}: {
  src?: string | null;
  alt: string;
  icon?: string;
  label?: string;
  className?: string;
  rounded?: string;
  priority?: boolean;
}) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt} loading={priority ? "eager" : "lazy"} className={`h-full w-full object-cover ${rounded} ${className}`} />
    );
  }
  return (
    <div className={`classic-placeholder flex h-full w-full flex-col items-center justify-center gap-2 border border-[#e2d5bf] text-center ${rounded} ${className}`}>
      {icon && (
        <span className="flex h-14 w-14 items-center justify-center rounded-full border border-[#d9c49c] bg-[#fffdf8]/80 text-2xl shadow-sm" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="px-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8a6a45]">{label}</span>
    </div>
  );
}

export function Eyebrow({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return (
    <p className={`flex items-center justify-center gap-3 text-[11px] font-semibold uppercase tracking-[0.3em] ${light ? "text-[#e6c98a]" : "text-[#9a7330]"}`}>
      <span className={`h-px w-8 ${light ? "bg-[#e6c98a]" : "bg-[#b8893b]"}`} aria-hidden="true" />
      {children}
      <span className={`h-px w-8 ${light ? "bg-[#e6c98a]" : "bg-[#b8893b]"}`} aria-hidden="true" />
    </p>
  );
}

export function ClassicHeading({ eyebrow, title, text }: { eyebrow?: string; title: string; text?: string }) {
  return (
    <div className="text-center">
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h2 className="font-classic mt-2 text-3xl font-semibold text-[#2b1a12] sm:text-4xl">{title}</h2>
      {text && <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#6d5a4a]">{text}</p>}
    </div>
  );
}

export function priceLabel(p: Pick<PublicProduct, "kind" | "priceGhs">) {
  if (p.kind === "ready" && p.priceGhs != null) return formatCedis(p.priceGhs);
  if (p.priceGhs != null) return `From ${formatCedis(p.priceGhs)}`;
  return "Price on request";
}

export function ProductCard({ p }: { p: PublicProduct }) {
  const photo = p.photos[0];
  const icon = SHOP_SECTIONS.find((s) => s.id === p.section)?.icon;
  const low = p.kind === "ready" && !p.soldOut && p.stock <= 3;
  return (
    <li className="group">
      <Link href={`/classic/p/${p.id}`} className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#e7dccb] bg-[#fffdf8] shadow-[0_1px_2px_rgba(43,26,18,0.06)] transition hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(43,26,18,0.12)]">
        <div className="relative aspect-[4/5] overflow-hidden">
          <ImageSlot src={photo?.url} alt={p.name} icon={icon} rounded="rounded-none" className={photo ? "transition duration-500 group-hover:scale-105" : ""} />
          <div className="absolute left-2 top-2 flex flex-col gap-1">
            {p.soldOut && <span className="rounded-full bg-[#2b1a12] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">Sold out</span>}
            {p.kind === "custom" && <span className="rounded-full bg-[#b8893b] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">Made for you</span>}
            {low && <span className="rounded-full bg-[#7a1f1f] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">Only {p.stock} left</span>}
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
          <p className="font-classic text-[15px] font-semibold leading-5 text-[#2b1a12]">{p.name}</p>
          {(p.sizes.length > 0 || p.colours.length > 0) && (
            <p className="text-[11px] text-[#8a7766]">
              {[p.sizes.length ? `${p.sizes.length} sizes` : "", p.colours.length ? `${p.colours.length} colours` : ""].filter(Boolean).join(" · ")}
            </p>
          )}
          <div className="mt-auto flex items-end justify-between gap-2 pt-2">
            <p className={`text-sm font-bold ${p.soldOut ? "text-[#a3958a] line-through decoration-1" : "text-[#6b3016]"}`}>{priceLabel(p)}</p>
            <span className="rounded-full border border-[#6b3016] px-2.5 py-1 text-[11px] font-semibold text-[#6b3016] transition group-hover:bg-[#6b3016] group-hover:text-white">
              {p.kind === "custom" ? "Request" : p.soldOut ? "View" : "Shop"}
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}

export function TrustRow() {
  const items = [
    { icon: "🇬🇭", title: "Made in Ghana", text: "Crafted with care by local hands" },
    { icon: "🔒", title: "Secure payment", text: "Mobile Money or card by Paystack" },
    { icon: "🚚", title: "Delivery nationwide", text: "By bus or courier, anywhere in Ghana" },
    { icon: "✨", title: "Custom orders", text: "Your name, photo or logo" },
  ];
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((i) => (
        <li key={i.title} className="flex items-start gap-3 rounded-2xl border border-[#e7dccb] bg-[#fffdf8] p-3 sm:p-4">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#f3e7cf] text-lg" aria-hidden="true">
            {i.icon}
          </span>
          <span>
            <span className="block text-sm font-semibold text-[#2b1a12]">{i.title}</span>
            <span className="block text-[11px] leading-4 text-[#7a6757]">{i.text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export const shopButton =
  "inline-flex items-center justify-center rounded-full bg-[#6b3016] px-6 py-3 text-sm font-semibold tracking-wide text-white shadow-sm transition hover:bg-[#4a1f0d]";
export const shopButtonGold =
  "inline-flex items-center justify-center rounded-full bg-[#b8893b] px-6 py-3 text-sm font-semibold tracking-wide text-white shadow-sm transition hover:bg-[#9a7330]";
export const shopButtonOutline =
  "inline-flex items-center justify-center rounded-full border border-current px-6 py-3 text-sm font-semibold tracking-wide transition";
export const shopCard = "rounded-2xl border border-[#e7dccb] bg-[#fffdf8] shadow-[0_1px_2px_rgba(43,26,18,0.06)]";
