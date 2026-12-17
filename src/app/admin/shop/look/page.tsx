import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { createClient } from "@/lib/supabase/server";
import { AdminShell } from "@/features/admin/AdminShell";
import { ShopLookForm } from "@/features/admin/cms/ShopLookForm";
import { ShopTabs } from "../ShopTabs";

export const metadata: Metadata = { title: "ARUKAH CLASSIC shop look" };

type P = { path: string; width: number; height: number } | null;
const photo = (raw: unknown): P =>
  raw && typeof raw === "object" && typeof (raw as { path?: unknown }).path === "string"
    ? { path: (raw as { path: string }).path, width: Number((raw as { width?: number }).width) || 0, height: Number((raw as { height?: number }).height) || 0 }
    : null;

export default async function ShopLookPage() {
  const admin = await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase.from("shop_settings").select("hero, section_images, custom_banner, packaging_video").eq("id", 1).maybeSingle();
  const hero = (data?.hero ?? {}) as { title?: string; subtitle?: string };
  const sections: Record<string, P> = {};
  for (const [k, v] of Object.entries((data?.section_images ?? {}) as Record<string, unknown>)) sections[k] = photo(v);

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">ARUKAH CLASSIC shop</h1>
      <ShopTabs active="/admin/shop/look" />
      <p className="mt-4 text-sm text-foreground/70">The photos on the shop page. Product photos are added on each product.</p>
      <div className="mt-6 max-w-4xl">
        <ShopLookForm
          look={{
            hero: photo(data?.hero),
            heroTitle: String(hero.title ?? ""),
            heroSubtitle: String(hero.subtitle ?? ""),
            sections,
            custom: photo(data?.custom_banner),
            videoPath: typeof (data?.packaging_video as { path?: unknown })?.path === "string" ? String((data?.packaging_video as { path: string }).path) : null,
            videoLink: typeof (data?.packaging_video as { link?: unknown })?.link === "string" ? String((data?.packaging_video as { link: string }).link) : "",
          }}
        />
      </div>
    </AdminShell>
  );
}
