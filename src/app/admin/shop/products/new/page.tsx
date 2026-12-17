import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { AdminShell } from "@/features/admin/AdminShell";
import { ShopProductForm } from "@/features/admin/cms/ShopProductForm";

export const metadata: Metadata = { title: "New product" };

export default async function NewShopProductPage() {
  const admin = await requireAdmin();
  return (
    <AdminShell email={admin.email}>
      <Link href="/admin/shop/products" className="text-sm text-foreground/60 hover:text-brand-primary-text">
        ← All products
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Add a product</h1>
      <div className="mt-6 max-w-2xl">
        <ShopProductForm
          product={{
            id: null,
            section: "",
            kind: "ready",
            name: "",
            description: "",
            price: "",
            sizes: "",
            colours: "",
            stock: "0",
            photos: [],
            visible: true,
            sortOrder: 0,
            fixedPrice: false,
            optionPrices: "",
          }}
        />
      </div>
    </AdminShell>
  );
}
