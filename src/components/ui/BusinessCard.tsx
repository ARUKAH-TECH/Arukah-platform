import Image from "next/image";
import Link from "next/link";

interface BusinessCardProps {
  name: string;
  description: string;
  href: string;
  logo: { src: string; width: number; height: number };
  brand: "tech" | "footwear" | "ziva" | "literacy" | "books";
}

export function BusinessCard({ name, description, href, logo, brand, badge }: BusinessCardProps & { badge?: string }) {
  return (
    <Link
      href={href}
      data-brand={brand === "literacy" || brand === "books" ? undefined : brand}
      className={`group relative flex flex-col gap-4 rounded-2xl border bg-white p-6 transition-colors hover:border-brand-primary-text dark:bg-zinc-900 ${badge ? "border-2 border-[#f2b705]" : "border-black/10 dark:border-white/10"}`}
    >
      {badge && (
        <span className="absolute right-4 top-4 animate-pulse rounded-full bg-red-600 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">{badge}</span>
      )}
      <Image
        src={logo.src}
        alt={`${name} logo`}
        width={56}
        height={56}
        className="h-14 w-14 object-contain"
      />
      <div>
        <h3 className="text-lg font-semibold text-foreground group-hover:text-brand-primary-text">
          {name}
        </h3>
        <p className="mt-1 text-sm leading-6 text-foreground/70">{description}</p>
      </div>
    </Link>
  );
}
