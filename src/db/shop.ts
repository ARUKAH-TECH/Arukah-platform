import "server-only";
import { createPublicClient, mediaPublicUrl } from "@/lib/supabase/public";
import type { ShopKind, ShopPhoto, ShopSection } from "@/config/shop";

export interface PublicProduct {
  id: string;
  section: ShopSection;
  kind: ShopKind;
  name: string;
  description: string;
  priceGhs: number | null;
  sizes: string[];
  colours: string[];
  stock: number;
  soldOut: boolean;
  photos: (ShopPhoto & { url: string })[];
}

interface ProductRow {
  id: string;
  section: ShopSection;
  kind: ShopKind;
  name: string;
  description: string;
  price_ghs: number | string | null;
  sizes: string[] | null;
  colours: string[] | null;
  stock: number;
  photos: ShopPhoto[] | null;
}

const COLUMNS = "id, section, kind, name, description, price_ghs, sizes, colours, stock, photos";

function toProduct(row: ProductRow): PublicProduct {
  const photos = Array.isArray(row.photos) ? row.photos.filter((p) => p && typeof p.path === "string") : [];
  return {
    id: row.id,
    section: row.section,
    kind: row.kind,
    name: row.name,
    description: row.description,
    priceGhs: row.price_ghs == null ? null : Number(row.price_ghs),
    sizes: row.sizes ?? [],
    colours: row.colours ?? [],
    stock: row.stock,
    soldOut: row.kind === "ready" && row.stock <= 0,
    photos: photos.map((p) => ({ ...p, url: mediaPublicUrl(p.path) })),
  };
}

/** Visible products for the shop page (RLS shows the public only visible, not archived ones). */
export async function getShopProducts(): Promise<PublicProduct[]> {
  try {
    const { data, error } = await createPublicClient()
      .from("shop_products")
      .select(COLUMNS)
      .eq("visible", true)
      .eq("archived", false)
      .order("sort_order")
      .order("created_at")
      .limit(500);
    if (error) throw error;
    return (data as ProductRow[]).map(toProduct);
  } catch (error) {
    console.error("[shop] products", error instanceof Error ? error.message : error);
    return [];
  }
}

export async function getShopProduct(id: string): Promise<PublicProduct | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data } = await createPublicClient()
    .from("shop_products")
    .select(COLUMNS)
    .eq("id", id)
    .eq("visible", true)
    .eq("archived", false)
    .maybeSingle();
  return data ? toProduct(data as ProductRow) : null;
}
