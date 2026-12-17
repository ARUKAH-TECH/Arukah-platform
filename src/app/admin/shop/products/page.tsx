import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { createClient } from "@/lib/supabase/server";
import { AdminShell } from "@/features/admin/AdminShell";
import { primaryButtonClasses } from "@/features/admin/ui";
import { formatCedis, SHOP_SECTIONS } from "@/config/shop";
import { ShopTabs } from "../ShopTabs";

export const metadata: Metadata = { title: "ARUKAH CLASSIC products" };

export default async function ShopProductsPage({ searchParams }: PageProps<"/admin/shop/products">) {
  const admin = await requireAdmin();
  const { show } = await searchParams;
  const archived = show === "archived";
  const supabase = await createClient();
  const { data: products } = await supabase
    .from("shop_products")
    .select("id, section, kind, name, price_ghs, stock, visible, archived, photos")
    .eq("archived", archived)
    .order("sort_order")
    .order("created_at")
    .limit(500);

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">ARUKAH CLASSIC shop</h1>
      <ShopTabs active="/admin/shop/products" />
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link href="/admin/shop/products/new" className={primaryButtonClasses}>
          Add a product
        </Link>
        <Link href={archived ? "/admin/shop/products" : "/admin/shop/products?show=archived"} className="text-sm underline">
          {archived ? "Show current products" : "Show archived products"}
        </Link>
      </div>

      {SHOP_SECTIONS.map((s) => {
        const list = (products ?? []).filter((p) => p.section === s.id);
        return (
          <section key={s.id} className="mt-6">
            <h2 className="font-semibold">
              {s.icon} {s.label} <span className="text-sm font-normal text-foreground/60">({list.length})</span>
            </h2>
            {list.length ? (
              <ul className="mt-2 flex flex-col divide-y divide-black/5 overflow-hidden rounded-2xl border border-black/10 bg-white dark:divide-white/5 dark:border-white/10 dark:bg-zinc-900">
                {list.map((p) => {
                  const photo = Array.isArray(p.photos) && p.photos[0]?.path;
                  return (
                    <li key={p.id}>
                      <Link href={`/admin/shop/products/${p.id}`} className="flex items-center gap-3 px-3 py-2 hover:bg-black/[0.03] dark:hover:bg-white/5">
                        {photo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={String(photo).startsWith("/") ? String(photo) : `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/${photo}`} alt="" className="h-12 w-12 rounded-lg object-cover" />
                        ) : (
                          <span className="h-12 w-12 rounded-lg bg-black/5 dark:bg-white/10" />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold">{p.name}</span>
                          <span className="text-xs text-foreground/60">
                            {p.kind === "custom" ? "Custom" : "Ready"} · {p.price_ghs != null ? formatCedis(Number(p.price_ghs)) : "price on WhatsApp"}
                            {p.kind === "ready" && ` · ${p.stock > 0 ? `${p.stock} in stock` : "SOLD OUT"}`}
                            {!p.visible && " · hidden"}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-foreground/50">No products yet.</p>
            )}
          </section>
        );
      })}
    </AdminShell>
  );
}
