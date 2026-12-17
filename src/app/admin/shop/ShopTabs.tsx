import Link from "next/link";

const TABS = [
  { href: "/admin/shop", label: "Orders" },
  { href: "/admin/shop/products", label: "Products" },
  { href: "/admin/shop/look", label: "Shop look (photos)" },
  { href: "/classic", label: "Open the shop" },
];

export function ShopTabs({ active }: { active: string }) {
  return (
    <nav className="mt-4 flex flex-wrap gap-2 text-sm">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`rounded-full border px-3 py-1 ${active === t.href ? "border-brand-primary-text font-medium" : "border-black/10 dark:border-white/10"}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
