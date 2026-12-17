"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, requireAdmin } from "@/server/auth";
import { createServiceClient } from "@/lib/supabase/service";
import { SHOP_SECTIONS, type OrderStatus } from "@/config/shop";
import type { CmsFormState } from "@/features/admin/cms/shared";
import { parseVideoLink } from "@/lib/video";

// ARUKAH CLASSIC admin. Every action checks the admin first, then writes with
// the server key (stock changes go through the row-locked database functions)
// and records what happened in the order's history.

const UUID = /^[0-9a-f-]{36}$/;

function refresh(orderId?: string) {
  // The shop list and each product page show stock, so refresh them straight away.
  revalidatePath("/classic");
  revalidatePath("/classic/p/[id]", "page");
  revalidatePath("/admin/shop", "layout");
  if (orderId) revalidatePath(`/admin/shop/orders/${orderId}`);
}

function money(raw: unknown): number | null | "invalid" {
  const value = String(raw ?? "").trim().replace(/,/g, "");
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100000 ? Math.round(n * 100) / 100 : "invalid";
}

function list(raw: unknown) {
  return [...new Set(String(raw ?? "").split(/[,\n]/).map((s) => s.trim().slice(0, 40)).filter(Boolean))].slice(0, 30);
}

async function log(orderId: string, actor: string, action: string, detail = "") {
  await createServiceClient().from("shop_order_events").insert({ order_id: orderId, actor: `admin ${actor}`.slice(0, 200), action, detail: detail.slice(0, 1000) });
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

export async function saveShopProduct(_prev: CmsFormState, formData: FormData): Promise<CmsFormState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const section = String(formData.get("section") ?? "");
  const kind = String(formData.get("kind") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const price = money(formData.get("price"));
  const stock = Math.floor(Number(String(formData.get("stock") ?? "0").trim() || "0"));
  const sortOrder = Math.floor(Number(String(formData.get("sortOrder") ?? "0").trim() || "0"));
  let photos: { path: string; width: number; height: number }[] = [];
  try {
    const parsed = JSON.parse(String(formData.get("photos") ?? "[]"));
    photos = (Array.isArray(parsed) ? parsed : [])
      .filter((p) => p && typeof p.path === "string" && (/^shop\/[0-9a-f-]{36}\.webp$/.test(p.path) || /^\/branding\/classic\/works\/[a-z0-9-]+\.webp$/.test(p.path)))
      .map((p) => ({ path: p.path, width: Number(p.width) || 0, height: Number(p.height) || 0 }))
      .slice(0, 8);
  } catch {
    return { status: "error", message: "The photos list is broken. Reload the page and try again." };
  }

  if (!SHOP_SECTIONS.some((s) => s.id === section)) return { status: "error", message: "Choose a section." };
  if (kind !== "ready" && kind !== "custom") return { status: "error", message: "Choose ready item or custom item." };
  if (!name || name.length > 120) return { status: "error", message: "Enter the item's name (up to 120 letters)." };
  if (description.length > 1500) return { status: "error", message: "Shorten the description (up to 1500 letters)." };
  if (price === "invalid") return { status: "error", message: "The price must be a number, e.g. 45 or 45.50." };
  if (kind === "ready" && (price == null || price < 1)) return { status: "error", message: "Ready items need a price of at least GH₵ 1." };
  if (price != null && price < 1) return { status: "error", message: "The price must be at least GH₵ 1, or empty." };
  if (!Number.isFinite(stock) || stock < 0 || stock > 100000) return { status: "error", message: "Stock must be a whole number, 0 or more." };

  // "Standard=225, VIP=352" → prices per option; the option names join the options list.
  const fixedPrice = kind === "custom" && formData.get("fixedPrice") === "on";
  const optionPrices: Record<string, number> = {};
  for (const part of String(formData.get("optionPrices") ?? "").split(/[,\n]/)) {
    const [label, value] = part.split("=").map((x) => x.trim());
    if (!label) continue;
    const n = Number(String(value ?? "").replace(/[^0-9.]/g, ""));
    if (!Number.isFinite(n) || n < 1 || n > 100000) return { status: "error", message: `Give a price for "${label}", e.g. ${label}=225.` };
    optionPrices[label.slice(0, 40)] = Math.round(n * 100) / 100;
  }
  if (fixedPrice && !Object.keys(optionPrices).length && (price == null || price < 1)) {
    return { status: "error", message: "A fixed-price item needs a price, or prices for each option." };
  }
  const sizes = list(formData.get("sizes"));
  for (const label of Object.keys(optionPrices)) if (!sizes.includes(label)) sizes.push(label);

  const row = {
    section,
    kind,
    name,
    description,
    price_ghs: price,
    sizes: sizes.slice(0, 30),
    fixed_price: fixedPrice,
    option_prices: fixedPrice ? optionPrices : {},
    colours: list(formData.get("colours")),
    stock: kind === "ready" ? stock : 0,
    photos,
    visible: formData.get("visible") === "on",
    sort_order: Number.isFinite(sortOrder) ? sortOrder : 0,
    updated_at: new Date().toISOString(),
  };
  const supabase = createServiceClient();
  if (id) {
    if (!UUID.test(id)) return { status: "error", message: "Unknown item." };
    const { error } = await supabase.from("shop_products").update(row).eq("id", id);
    if (error) {
      console.error("[admin] shop product update", error.message);
      return { status: "error", message: "Couldn't save. Please try again." };
    }
    await audit("shop_product.update", { id, name, stock: row.stock, price });
    refresh();
    return { status: "saved", message: "Saved." };
  }
  const { data, error } = await supabase.from("shop_products").insert(row).select("id").single();
  if (error || !data) {
    console.error("[admin] shop product insert", error?.message);
    return { status: "error", message: "Couldn't save. Please try again." };
  }
  await audit("shop_product.create", { id: data.id, name });
  refresh();
  redirect(`/admin/shop/products/${data.id}?saved=1`);
}

/** Archive hides an item for good (orders keep their copy of its name and price); restore brings it back. */
export async function setShopProductArchived(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const archived = formData.get("archived") === "true";
  if (!UUID.test(id)) return;
  await createServiceClient().from("shop_products").update({ archived, updated_at: new Date().toISOString() }).eq("id", id);
  await audit(archived ? "shop_product.archive" : "shop_product.restore", { id });
  refresh();
  revalidatePath(`/admin/shop/products/${id}`);
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

/** Next steps the owner may choose, by order kind. */
const ALLOWED: Record<string, OrderStatus[]> = {
  ready: ["making", "sent", "delivered"],
  custom: ["making", "sent", "delivered"],
};

async function loadOrder(id: string) {
  const { data } = await createServiceClient()
    .from("shop_orders")
    .select("id, reference, kind, status, paid, payment_method, total_ghs, stock_taken")
    .eq("id", id)
    .maybeSingle();
  return data;
}

/** Custom order: set the price agreed on WhatsApp. The buyer can then pay on their order page. */
export async function setShopOrderPrice(_prev: CmsFormState, formData: FormData): Promise<CmsFormState> {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const price = money(formData.get("price"));
  if (!UUID.test(id)) return { status: "error", message: "Unknown order." };
  if (price == null || price === "invalid" || price < 1) return { status: "error", message: "Enter the agreed price, e.g. 120." };
  const order = await loadOrder(id);
  if (!order || order.kind !== "custom") return { status: "error", message: "Only custom orders get a price here." };
  if (order.paid || !["request", "price_set"].includes(order.status)) return { status: "error", message: "This order is already paid or closed." };
  const { error } = await createServiceClient()
    .from("shop_orders")
    .update({ total_ghs: price, status: "price_set", updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("paid", false);
  if (error) return { status: "error", message: "Couldn't save. Please try again." };
  await log(id, admin.email, "price_set", `GHS ${price.toFixed(2)}`);
  await audit("shop_order.price", { id, price });
  refresh(id);
  return { status: "saved", message: "Price saved. Now send the pay link to the buyer on WhatsApp." };
}

/** Pay on delivery (or any payment outside Paystack): record the money by hand, with its MoMo or cash reference. */
export async function markShopOrderPaid(_prev: CmsFormState, formData: FormData): Promise<CmsFormState> {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const amount = money(formData.get("amount"));
  const how = String(formData.get("how") ?? "");
  const ref = String(formData.get("reference") ?? "").trim().slice(0, 150);
  if (!UUID.test(id)) return { status: "error", message: "Unknown order." };
  if (amount == null || amount === "invalid" || amount <= 0) return { status: "error", message: "Enter the amount received." };
  if (!["MoMo", "Cash", "Bank"].includes(how)) return { status: "error", message: "Choose MoMo, cash or bank." };
  if (!ref) return { status: "error", message: "Enter the MoMo transaction ID or a cash note (who received it, when)." };
  const order = await loadOrder(id);
  if (!order) return { status: "error", message: "Unknown order." };
  if (order.paid) return { status: "error", message: "This order is already marked paid." };
  if (order.status === "cancelled") return { status: "error", message: "This order is cancelled." };
  if (order.kind === "custom" && order.status === "request") return { status: "error", message: "Set the agreed price first." };

  const supabase = createServiceClient();
  // A ready order paid outside Paystack takes its stock now (if not already taken).
  if (order.kind === "ready" && !order.stock_taken) {
    const { data: got } = await supabase.rpc("shop_take_stock", { p_order: id });
    if (got !== true) return { status: "error", message: "Not enough stock left for this order. Add stock first, or cancel it." };
  }
  const { error } = await supabase
    .from("shop_orders")
    .update({
      paid: true,
      amount_paid_ghs: amount,
      paid_at: new Date().toISOString(),
      payment_reference: `${how} ${ref}`.slice(0, 200),
      status: ["new", "price_set", "request"].includes(order.status) ? "paid" : order.status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("paid", false);
  if (error) return { status: "error", message: "Couldn't save. Please try again." };
  await log(id, admin.email, "paid_by_hand", `GHS ${amount.toFixed(2)} by ${how}: ${ref}`);
  await audit("shop_order.mark_paid", { id, amount, how, ref });
  refresh(id);
  return { status: "saved", message: "Marked paid." };
}

export async function setShopOrderStatus(_prev: CmsFormState, formData: FormData): Promise<CmsFormState> {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "") as OrderStatus;
  if (!UUID.test(id)) return { status: "error", message: "Unknown order." };
  const order = await loadOrder(id);
  if (!order) return { status: "error", message: "Unknown order." };
  if (order.status === "cancelled") return { status: "error", message: "This order is cancelled." };
  if (!ALLOWED[order.kind]?.includes(status)) return { status: "error", message: "Choose the order's progress." };
  // Work starts only after payment, except pay on delivery orders.
  const mayWork = order.paid || (order.kind === "ready" && order.payment_method === "delivery");
  if (!mayWork) return { status: "error", message: "This order isn't paid yet. Start work only after payment is confirmed." };
  const { error } = await createServiceClient().from("shop_orders").update({ status, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { status: "error", message: "Couldn't save. Please try again." };
  await log(id, admin.email, "status", status);
  await audit("shop_order.status", { id, status });
  refresh(id);
  return { status: "saved", message: "Saved." };
}

export async function saveShopOrderNote(_prev: CmsFormState, formData: FormData): Promise<CmsFormState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { status: "error", message: "Unknown order." };
  const note = String(formData.get("note") ?? "").trim().slice(0, 2000);
  const { error } = await createServiceClient().from("shop_orders").update({ admin_note: note, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { status: "error", message: "Couldn't save. Please try again." };
  refresh(id);
  return { status: "saved", message: "Note saved." };
}

/** Cancelling puts the order's stock back. */
export async function cancelShopOrder(_prev: CmsFormState, formData: FormData): Promise<CmsFormState> {
  const admin = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
  if (!UUID.test(id)) return { status: "error", message: "Unknown order." };
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "CANCEL") return { status: "error", message: "Type CANCEL to confirm." };
  const order = await loadOrder(id);
  if (!order) return { status: "error", message: "Unknown order." };
  if (order.status === "cancelled") return { status: "error", message: "Already cancelled." };
  const supabase = createServiceClient();
  await supabase.rpc("shop_return_stock", { p_order: id });
  const { error } = await supabase.from("shop_orders").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { status: "error", message: "Couldn't cancel. Please try again." };
  await log(id, admin.email, "cancelled", reason);
  await audit("shop_order.cancel", { id, reason });
  refresh(id);
  return {
    status: "saved",
    message: order.paid ? "Cancelled and stock returned. This order was paid: refund the buyer by MoMo yourself." : "Cancelled and stock returned.",
  };
}

// ---------------------------------------------------------------------------
// Shop look: banner, collection photos and the custom-orders photo
// ---------------------------------------------------------------------------

function lookPhoto(raw: unknown): { path: string; width: number; height: number } | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { path?: unknown; width?: unknown; height?: unknown };
  if (typeof r.path !== "string" || !/^shop\/[0-9a-f-]{36}\.webp$/.test(r.path)) return null;
  return { path: r.path, width: Number(r.width) || 0, height: Number(r.height) || 0 };
}

export async function saveShopLook(_prev: CmsFormState, formData: FormData): Promise<CmsFormState> {
  await requireAdmin();
  let parsed: { hero?: unknown; sections?: Record<string, unknown>; custom?: unknown; video?: { path?: unknown } | null };
  try {
    parsed = JSON.parse(String(formData.get("look") ?? "{}"));
  } catch {
    return { status: "error", message: "Something went wrong. Reload the page and try again." };
  }
  const title = String(formData.get("heroTitle") ?? "").trim().slice(0, 80);
  const subtitle = String(formData.get("heroSubtitle") ?? "").trim().slice(0, 200);
  const sectionImages: Record<string, { path: string; width: number; height: number }> = {};
  for (const s of SHOP_SECTIONS) {
    const img = lookPhoto(parsed.sections?.[s.id]);
    if (img) sectionImages[s.id] = img;
  }
  const hero = { ...(lookPhoto(parsed.hero) ?? {}), title, subtitle };
  // Packaging video: an uploaded file, or a YouTube/TikTok link.
  const link = String(formData.get("videoLink") ?? "").trim().slice(0, 500);
  const videoPath = typeof parsed.video?.path === "string" && /^packaging\/[0-9a-f-]{36}\.(mp4|webm|mov)$/.test(parsed.video.path) ? parsed.video.path : null;
  if (link && !videoPath && !parseVideoLink(link)) return { status: "error", message: "The video link must be a YouTube or TikTok link." };
  const packagingVideoValue = videoPath ? { path: videoPath } : link ? { link } : {};
  const { error } = await createServiceClient()
    .from("shop_settings")
    .upsert({ id: 1, hero, section_images: sectionImages, custom_banner: lookPhoto(parsed.custom) ?? {}, packaging_video: packagingVideoValue, updated_at: new Date().toISOString() });
  if (error) {
    console.error("[admin] shop look", error.message);
    return { status: "error", message: "Couldn't save. Please try again." };
  }
  await audit("shop_look.update", { sections: Object.keys(sectionImages) });
  refresh();
  return { status: "saved", message: "Saved. The shop shows the new photos within a minute." };
}
