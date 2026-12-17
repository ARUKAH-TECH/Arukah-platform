import "server-only";
import { createPublicClient, mediaPublicUrl } from "@/lib/supabase/public";
import { supabaseUrl } from "@/lib/supabase/env";
import { parseVideoLink } from "@/lib/video";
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
  /** Personalised item with a set price: the buyer pays straight away. */
  fixedPrice: boolean;
  /** Price for each option (e.g. Standard, VIP, VVIP), when set. */
  optionPrices: Record<string, number>;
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
  fixed_price: boolean | null;
  option_prices: Record<string, number | string> | null;
}

const COLUMNS = "id, section, kind, name, description, price_ghs, sizes, colours, stock, photos, fixed_price, option_prices";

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
    // Our own bundled photos live on the website itself ("/branding/..."); uploads are in Supabase.
    photos: photos.map((p) => ({ ...p, url: p.path.startsWith("/branding/") ? p.path : mediaPublicUrl(p.path) })),
    fixedPrice: Boolean(row.fixed_price),
    optionPrices: Object.fromEntries(
      Object.entries(row.option_prices ?? {})
        .map(([k, v]) => [k, Number(v)] as const)
        .filter(([, v]) => Number.isFinite(v) && v >= 1),
    ),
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

// ---------------------------------------------------------------------------
// Shop look: the pictures the owner chose in Admin → ARUKAH CLASSIC → Shop look.
// ---------------------------------------------------------------------------

export interface LookImage {
  url: string;
  width: number;
  height: number;
}

export interface ShopLook {
  hero: (LookImage & { title: string; subtitle: string }) | null;
  heroTitle: string;
  heroSubtitle: string;
  sections: Partial<Record<ShopSection, LookImage>>;
  customBanner: LookImage | null;
  /** How orders are packed: an uploaded video, or a YouTube/TikTok link. */
  packagingVideo: { kind: "file"; url: string } | { kind: "youtube"; embedUrl: string } | { kind: "tiktok"; url: string } | null;
}

function packagingVideo(raw: unknown): ShopLook["packagingVideo"] {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { path?: unknown; link?: unknown };
  if (typeof r.path === "string" && /^packaging\/[0-9a-f-]{36}\.(mp4|webm|mov)$/.test(r.path)) {
    return { kind: "file", url: `${supabaseUrl()}/storage/v1/object/public/shop-videos/${r.path}` };
  }
  if (typeof r.link === "string") {
    const v = parseVideoLink(r.link);
    if (v?.platform === "youtube") return { kind: "youtube", embedUrl: v.embedUrl };
    if (v?.platform === "tiktok") return { kind: "tiktok", url: v.url };
  }
  return null;
}

type Raw = { path?: string; width?: number; height?: number; title?: string; subtitle?: string } | null | undefined;

function lookImage(raw: Raw): LookImage | null {
  if (!raw || typeof raw.path !== "string" || !/^shop\/[0-9a-f-]{36}\.webp$/.test(raw.path)) return null;
  return { url: mediaPublicUrl(raw.path), width: Number(raw.width) || 1600, height: Number(raw.height) || 900 };
}

export async function getShopLook(): Promise<ShopLook> {
  const empty: ShopLook = { hero: null, heroTitle: "", heroSubtitle: "", sections: {}, customBanner: null, packagingVideo: null };
  try {
    const { data } = await createPublicClient().from("shop_settings").select("hero, section_images, custom_banner, packaging_video").eq("id", 1).maybeSingle();
    if (!data) return empty;
    const hero = (data.hero ?? {}) as Raw & { title?: string; subtitle?: string };
    const heroImage = lookImage(hero);
    const sections: ShopLook["sections"] = {};
    for (const [key, value] of Object.entries((data.section_images ?? {}) as Record<string, Raw>)) {
      const img = lookImage(value);
      if (img) sections[key as ShopSection] = img;
    }
    // Our own work photos fill these tiles until the owner chooses others in Admin.
    sections.packaging_boxes ??= { url: "/branding/classic/works/packaging-box.webp", width: 1056, height: 510 };
    sections.poly_bags ??= { url: "/branding/classic/works/poly-bags.webp", width: 478, height: 850 };
    return {
      hero: heroImage ? { ...heroImage, title: String(hero?.title ?? ""), subtitle: String(hero?.subtitle ?? "") } : null,
      heroTitle: String(hero?.title ?? "").slice(0, 80),
      heroSubtitle: String(hero?.subtitle ?? "").slice(0, 200),
      sections,
      customBanner: lookImage(data.custom_banner as Raw),
      packagingVideo: packagingVideo(data.packaging_video),
    };
  } catch (error) {
    console.error("[shop] look", error instanceof Error ? error.message : error);
    return empty;
  }
}
