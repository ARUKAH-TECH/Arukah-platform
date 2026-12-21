import Link from "next/link";
import type { ReactNode } from "react";
import { CLASSIC_PHONE_DISPLAY, CLASSIC_PHONE_TEL, classicWhatsApp, formatCedis, SHOP_SECTIONS } from "@/config/shop";
import type { PublicProduct } from "@/db/shop";

// Shared pieces of the ARUKAH CLASSIC look: espresso brown, gold and cream.

export const GOLD = "#d4a017";
export const CROWN = "/branding/classic/crown.webp";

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
    <div className={`classic-placeholder flex h-full w-full flex-col items-center justify-center gap-2 border border-[#e8d9a8] text-center ${rounded} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={CROWN} alt="" aria-hidden="true" className="w-[38%] max-w-[120px] drop-shadow-[0_4px_6px_rgba(0,0,0,0.25)]" />
      <span className="px-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#8a6410]">{label}</span>
      {icon && <span className="sr-only">{icon}</span>}
    </div>
  );
}

export function Eyebrow({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return (
    <p className={`flex items-center justify-center gap-3 text-[11px] font-semibold uppercase tracking-[0.3em] ${light ? "text-[#f3c64b]" : "text-[#8a6410]"}`}>
      <span className={`h-px w-8 ${light ? "bg-[#f3c64b]" : "bg-[#d4a017]"}`} aria-hidden="true" />
      {children}
      <span className={`h-px w-8 ${light ? "bg-[#f3c64b]" : "bg-[#d4a017]"}`} aria-hidden="true" />
    </p>
  );
}

export function ClassicHeading({ eyebrow, title, text }: { eyebrow?: string; title: string; text?: string }) {
  return (
    <div className="text-center">
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h2 className="font-classic mt-2 text-3xl font-semibold text-[#111111] sm:text-4xl">{title}</h2>
      {text && <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#5c5546]">{text}</p>}
    </div>
  );
}

export function priceLabel(p: Pick<PublicProduct, "kind" | "priceGhs" | "fixedPrice" | "optionPrices">) {
  if (p.kind === "ready" && p.priceGhs != null) return formatCedis(p.priceGhs);
  const options = Object.values(p.optionPrices ?? {});
  if (p.fixedPrice && options.length) {
    const low = Math.min(...options);
    return options.every((v) => v === low) ? formatCedis(low) : `From ${formatCedis(low)}`;
  }
  if (p.fixedPrice && p.priceGhs != null) return formatCedis(p.priceGhs);
  if (p.priceGhs != null) return `From ${formatCedis(p.priceGhs)}`;
  return "Price on request";
}

export function ProductCard({ p }: { p: PublicProduct }) {
  const photo = p.photos[0];
  const icon = SHOP_SECTIONS.find((s) => s.id === p.section)?.icon;
  const low = p.kind === "ready" && !p.soldOut && p.stock <= 3;
  return (
    <li className="group">
      <Link href={`/classic/p/${p.id}`} className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#ebe2c9] bg-[#ffffff] shadow-[0_1px_2px_rgba(17,17,17,0.06)] transition hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(17,17,17,0.12)]">
        <div className="relative aspect-[4/5] overflow-hidden">
          <ImageSlot src={photo?.url} alt={p.name} icon={icon} rounded="rounded-none" className={photo ? "transition duration-500 group-hover:scale-105" : ""} />
          <div className="absolute left-2 top-2 flex flex-col gap-1">
            {p.soldOut && <span className="rounded-full bg-[#111111] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#f3c64b]">Sold out</span>}
            {p.kind === "custom" && <span className="rounded-full bg-[#d4a017] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#111111]">Made for you</span>}
            {low && <span className="rounded-full bg-[#7a1f1f] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">Only {p.stock} left</span>}
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
          <p className="font-classic text-[15px] font-semibold leading-5 text-[#111111]">{p.name}</p>
          {(p.sizes.length > 0 || p.colours.length > 0) && (
            <p className="text-[11px] text-[#7a7366]">
              {[p.sizes.length ? `${p.sizes.length} sizes` : "", p.colours.length ? `${p.colours.length} colours` : ""].filter(Boolean).join(" · ")}
            </p>
          )}
          <div className="mt-auto flex items-end justify-between gap-2 pt-2">
            <p className={`text-sm font-bold ${p.soldOut ? "text-[#a39d8f] line-through decoration-1" : "text-[#8a6410]"}`}>{priceLabel(p)}</p>
            <span className="rounded-full border border-[#111111] px-2.5 py-1 text-[11px] font-semibold text-[#8a6410] transition group-hover:bg-[#111111] group-hover:text-[#f3c64b]">
              {p.kind === "custom" ? (p.fixedPrice ? "Order" : "Request") : p.soldOut ? "View" : "Shop"}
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
        <li key={i.title} className="flex items-start gap-3 rounded-2xl border border-[#ebe2c9] bg-[#ffffff] p-3 sm:p-4">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#f5e6b8] text-lg" aria-hidden="true">
            {i.icon}
          </span>
          <span>
            <span className="block text-sm font-semibold text-[#111111]">{i.title}</span>
            <span className="block text-[11px] leading-4 text-[#6b6455]">{i.text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export const shopButton =
  "inline-flex items-center justify-center rounded-full bg-[#111111] px-6 py-3 text-sm font-semibold tracking-wide text-[#f3c64b] shadow-sm transition hover:bg-[#2a2a2a]";
export const shopButtonGold =
  "inline-flex items-center justify-center rounded-full bg-gradient-to-b from-[#f3c64b] to-[#d4a017] px-6 py-3 text-sm font-bold tracking-wide text-[#111111] shadow-sm transition hover:bg-[#b8890f]";
export const shopButtonOutline =
  "inline-flex items-center justify-center rounded-full border border-current px-6 py-3 text-sm font-semibold tracking-wide transition";
export const shopCard = "rounded-2xl border border-[#ebe2c9] bg-[#ffffff] shadow-[0_1px_2px_rgba(17,17,17,0.06)]";

/** Contact us: tap Call to open the dial pad, or WhatsApp to open a chat with the same number. */
export function ShopContact({ compact = false }: { compact?: boolean }) {
  return (
    <section id="contact" className={`scroll-mt-20 ${compact ? "" : "bg-[#0b0b0b] py-14"}`}>
      <div className={compact ? "rounded-3xl bg-[#0b0b0b] p-5" : "mx-auto max-w-3xl px-4"}>
        <div className="text-center">
          <Eyebrow light>Contact us</Eyebrow>
          <h2 className={`font-classic mt-2 font-semibold text-white ${compact ? "text-2xl" : "text-3xl sm:text-4xl"}`}>Call or chat with ARUKAH CLASSIC</h2>
          <a href={CLASSIC_PHONE_TEL} className="font-classic mt-3 inline-block text-3xl font-semibold tracking-wide text-[#f3c64b]">
            {CLASSIC_PHONE_DISPLAY}
          </a>
          <p className="mt-1 text-sm text-[#f5e6b8]/80">Orders, bulk purchase and questions.</p>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <a href={CLASSIC_PHONE_TEL} className={`${shopButtonGold} gap-2`}>
            <span aria-hidden="true">📞</span> Call us
          </a>
          <a
            href={classicWhatsApp("Hello ARUKAH CLASSIC, I would like to order.")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] px-6 py-3 text-sm font-bold text-black"
          >
            <span aria-hidden="true">💬</span> WhatsApp
          </a>
        </div>
      </div>
    </section>
  );
}

/** Each package opens WhatsApp with the package already named. */
export function PackageWhatsAppList({ name, prices, light = false }: { name: string; prices: Record<string, number>; light?: boolean }) {
  return (
    <ul className="grid grid-cols-3 gap-2">
      {Object.entries(prices).sort((x, y) => x[1] - y[1]).map(([label, price]) => (
        <li key={label}>
          <a
            href={classicWhatsApp(`Hello ARUKAH CLASSIC, I would like the ${name}: ${label} (${formatCedis(price)}). Please deliver it to me.`)}
            target="_blank"
            rel="noopener noreferrer"
            className={`block rounded-2xl border p-2 text-center transition hover:-translate-y-0.5 ${
              light ? "border-[#d4a017]/70 bg-black/30" : "border-[#e2c977] bg-[#fffaf0]"
            }`}
          >
            <span className={`block text-[10px] font-bold uppercase tracking-[0.18em] ${light ? "text-[#f3c64b]" : "text-[#8a6410]"}`}>{label}</span>
            <span className={`font-classic block text-lg font-semibold ${light ? "text-white" : "text-[#111111]"}`}>{formatCedis(price)}</span>
            <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#25D366] px-2 py-0.5 text-[10px] font-bold text-black">💬 Order</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

const PACKAGING_SERVICES = [
  { label: "Gift wrapping", text: "Hello ARUKAH CLASSIC, I would like gift wrapping." },
  { label: "Wedding souvenirs", text: "Hello ARUKAH CLASSIC, I would like to ask about wedding souvenirs." },
  { label: "Event packs", text: "Hello ARUKAH CLASSIC, I would like to ask about event packs." },
  { label: "Corporate gifts", text: "Hello ARUKAH CLASSIC, I would like to ask about corporate gifts." },
  { label: "Packaging boxes", text: "Hello ARUKAH CLASSIC, I would like packaging boxes." },
  { label: "Customised poly bags", text: "Hello ARUKAH CLASSIC, I would like customised poly bags." },
];

const GIFT = (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 9h18v4H3zM5 13v8h14v-8M12 9v12M12 9c-2-4-6-4-6-1.5S9 9 12 9zM12 9c2-4 6-4 6-1.5S15 9 12 9z" />
  </svg>
);

/** Packaging: ask on WhatsApp, the packing video, and packaging services that each open WhatsApp. */
export function PackagingSection({
  video,
  poster,
}: {
  video: { kind: "file"; url: string } | { kind: "youtube"; embedUrl: string } | { kind: "tiktok"; url: string } | null;
  poster?: string;
}) {
  return (
    <section id="packaging" className="scroll-mt-20 py-14">
      <div className="mx-auto max-w-4xl px-4">
        <div className="rounded-3xl border border-[#d4a017]/60 bg-gradient-to-b from-[#1a1407] to-[#0b0b0b] p-5 text-[#f5e6b8] sm:p-8">
          <Eyebrow light>Packaging</Eyebrow>
          <h2 className="font-classic mt-2 text-center text-3xl font-semibold text-white sm:text-4xl">Beautifully packed, ready to give</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-sm leading-6 text-[#f5e6b8]/85">
            Every order leaves our workshop carefully packed. We also make gift wrapping, souvenirs, event packs, corporate gifts, packaging boxes and branded poly bags.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <a href={classicWhatsApp("Hello ARUKAH CLASSIC, I would like to ask about packaging.")} target="_blank" rel="noopener noreferrer" className={`${shopButtonGold} gap-2`}>
              <span aria-hidden="true">💬</span> Ask about packaging
            </a>
            <a href="#custom" className="inline-flex items-center justify-center rounded-full border border-[#f5e6b8]/60 px-6 py-3 text-sm font-semibold text-[#f5e6b8] hover:bg-white/10">
              How it works
            </a>
          </div>

          <figure className="mt-6 overflow-hidden rounded-3xl border border-[#d4a017]/50 bg-[#111111]">
            {video?.kind === "file" ? (
              <video src={video.url} poster={poster} controls playsInline preload="metadata" className="aspect-video w-full bg-black object-contain" />
            ) : video?.kind === "youtube" ? (
              <iframe
                src={video.embedUrl}
                title="How your order is packed for delivery"
                loading="lazy"
                allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="aspect-video w-full"
              />
            ) : video?.kind === "tiktok" ? (
              <a href={video.url} target="_blank" rel="noopener noreferrer" className="flex aspect-video w-full flex-col items-center justify-center gap-2 text-[#f3c64b]">
                <span className="text-4xl" aria-hidden="true">▶</span>
                <span className="text-sm font-semibold">Watch the packaging video on TikTok</span>
              </a>
            ) : (
              <div className="aspect-video w-full">
                <ImageSlot alt="" label="Packaging video coming soon" rounded="rounded-none" />
              </div>
            )}
            <figcaption className="px-4 py-3 text-sm">How your order is packed for delivery</figcaption>
          </figure>

          <ul className="mt-5 grid grid-cols-2 gap-3">
            {PACKAGING_SERVICES.map((s) => (
              <li key={s.label}>
                <a
                  href={classicWhatsApp(s.text)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-full items-center gap-3 rounded-2xl border border-[#d4a017]/50 bg-white/5 p-3 text-sm font-semibold text-[#f5e6b8] transition hover:bg-white/10 sm:p-4"
                >
                  <span className="text-[#f3c64b]">{GIFT}</span>
                  <span className="flex-1 leading-5">{s.label}</span>
                  <span className="text-[#25D366]" aria-hidden="true">💬</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

const MOVING_ITEMS = [
  "Ghana-made slippers",
  "Boutique clothes",
  "Custom cups",
  "Custom flasks",
  "Picture frames",
  "Custom T-shirts",
  "Key holders",
  "Gift packages",
  "Packaging boxes",
  "Customised poly bags",
  "Wedding souvenirs",
  "Corporate gifts",
];

/** A gold-on-black strip of our products that moves across the screen. */
export function MovingProducts() {
  const row = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center gap-6 pr-6" aria-hidden={hidden || undefined}>
      {MOVING_ITEMS.map((item) => (
        <li key={item} className="flex items-center gap-6 whitespace-nowrap">
          <span className="font-classic text-lg font-semibold text-[#f5e6b8] sm:text-xl">{item}</span>
          <span className="text-sm text-[#d4a017]" aria-hidden="true">◆</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="overflow-hidden border-y border-[#d4a017]/60 bg-[#0b0b0b] py-3" aria-label="What we make">
      <div className="classic-marquee flex w-max">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
