import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth";
import { createClient } from "@/lib/supabase/server";
import { AdminShell } from "@/features/admin/AdminShell";
import { ShopProductForm } from "@/features/admin/cms/ShopProductForm";
import { setShopProductArchived } from "@/features/admin/cms/shopActions";
import { secondaryButtonClasses } from "@/features/admin/ui";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditShopProductPage({ params, searchParams }: PageProps<"/admin/shop/products/[id]">) {
  const admin = await requireAdmin();
  const { id } = await params;
  const { saved } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: p } = await supabase.from("shop_products").select("*").eq("id", id).maybeSingle();
  if (!p) notFound();

  return (
    <AdminShell email={admin.email}>
      <Link href="/admin/shop/products" className="text-sm text-foreground/60 hover:text-brand-primary-text">
        ← All products
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{p.name}</h1>
      {p.archived && <p className="mt-2 rounded-xl bg-black/5 p-3 text-sm dark:bg-white/10">This product is archived: it is not shown in the shop.</p>}
      {!p.archived && p.visible && (
        <p className="mt-1 text-sm">
          <Link href={`/classic/p/${p.id}`} className="underline">
            See it in the shop
          </Link>
        </p>
      )}
      <div className="mt-6 max-w-2xl">
        <ShopProductForm
          justSaved={saved === "1"}
          product={{
            id: p.id,
            section: p.section,
            kind: p.kind,
            name: p.name,
            description: p.description,
            price: p.price_ghs != null ? String(p.price_ghs) : "",
            sizes: (p.sizes ?? []).join(", "),
            colours: (p.colours ?? []).join(", "),
            stock: String(p.stock),
            photos: Array.isArray(p.photos) ? p.photos : [],
            visible: p.visible,
            sortOrder: p.sort_order,
            fixedPrice: Boolean(p.fixed_price),
            optionPrices: Object.entries((p.option_prices ?? {}) as Record<string, number>)
              .map(([k, v]) => `${k}=${v}`)
              .join(", "),
          }}
        />
        <form action={setShopProductArchived} className="mt-10 border-t border-black/10 pt-6 dark:border-white/10">
          <input type="hidden" name="id" value={p.id} />
          <input type="hidden" name="archived" value={p.archived ? "false" : "true"} />
          <p className="text-sm text-foreground/60">
            {p.archived ? "Bring this product back to the admin list." : "Archive removes the product from the shop. Past orders keep its name and price."}
          </p>
          <button type="submit" className={`mt-2 ${secondaryButtonClasses}`}>
            {p.archived ? "Restore product" : "Archive product"}
          </button>
        </form>
      </div>
    </AdminShell>
  );
}
