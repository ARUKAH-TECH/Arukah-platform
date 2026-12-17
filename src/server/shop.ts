import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createServiceClient } from "@/lib/supabase/service";
import { initializeTransaction, toPesewas, verifyTransaction } from "@/server/paystack";
import { quickPaymentsEnabled } from "@/server/quickPayments";
import { mailReady, sendMail, type MailBrand } from "@/server/mail";
import { CLASSIC_NAME, CLASSIC_PATH, formatCedis, phoneKey, STATUS_LABELS, type OrderStatus } from "@/config/shop";

// ARUKAH CLASSIC shop: every order, payment and stock change goes through the
// database functions in supabase/migrations/20261217080000_arukah_classic_shop.sql,
// called here with the service key. Prices always come from the database.

export const CLASSIC_MAIL: MailBrand = {
  name: CLASSIC_NAME,
  tagline: "Shop · by ZIVARUKAH VENTURES",
  link: "zivarukah.com/classic",
  button: "Open the order",
  footer: "Sent by the ARUKAH CLASSIC shop on zivarukah.com.",
  icon: "https://zivarukah.com/branding/classic/arukah-classic-logo.png",
};

export function siteUrl() {
  return (process.env.SITE_URL ?? "https://zivarukah.com").trim().replace(/\/$/, "");
}

/** Online payment works when Paystack, the service key, SITE_URL and the receipt email are set in Vercel. */
export function shopPaymentsEnabled() {
  return quickPaymentsEnabled();
}

export function orderLink(reference: string, key: string, absolute = false) {
  const path = `${CLASSIC_PATH}/order/${reference}?k=${key}`;
  return absolute ? `${siteUrl()}${path}` : path;
}

export type ShopResult<T> = ({ ok: true } & T) | { ok: false; message: string };

function friendly(error: { message?: string; code?: string } | null | undefined, fallback: string) {
  // Messages raised on purpose by the database functions (errcode P0001) are written for buyers.
  if (error?.code === "P0001" && error.message) return error.message;
  return fallback;
}

function refreshShop() {
  // The shop list and each product page show stock, so refresh them straight away.
  revalidatePath("/classic");
  revalidatePath("/classic/p/[id]", "page");
  revalidatePath("/admin/shop", "layout");
}

// ---------------------------------------------------------------------------
// Placing orders
// ---------------------------------------------------------------------------

export interface Contact {
  name: string;
  phone: string;
  town: string;
  pickup: string;
  note: string;
}

export interface BasketLine {
  productId: string;
  size: string;
  colour: string;
  quantity: number;
}

export async function placeReadyOrder(
  contact: Contact,
  method: "online" | "delivery",
  lines: BasketLine[],
): Promise<ShopResult<{ orderId: string; reference: string; key: string; total: number }>> {
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("shop_place_ready_order", {
    p_name: contact.name,
    p_phone: contact.phone,
    p_town: contact.town,
    p_pickup: contact.pickup,
    p_note: contact.note,
    p_method: method,
    p_items: lines.map((l) => ({ product_id: l.productId, size: l.size, colour: l.colour, quantity: l.quantity })),
  });
  const row = Array.isArray(data) ? data[0] : null;
  if (error || !row) {
    if (error) console.error("[shop] place ready order", error.message);
    return { ok: false, message: friendly(error, "Your order couldn't be sent. Please try again.") };
  }
  refreshShop();
  return { ok: true, orderId: row.order_id, reference: row.reference, key: row.access_key, total: Number(row.total_ghs) };
}

export async function placeCustomRequest(
  contact: Contact,
  input: { productId: string; quantity: number; size: string; colour: string; printText: string; uploadPath: string | null },
): Promise<ShopResult<{ orderId: string; reference: string; key: string; payNow: boolean }>> {
  const supabase = createServiceClient();
  if (input.uploadPath) {
    // The photo must really have been uploaded through our one-time link.
    const name = input.uploadPath.replace(/^requests\//, "");
    const { data: found } = await supabase.storage.from("shop-uploads").list("requests", { search: name, limit: 1 });
    if (!found?.some((f) => f.name === name)) return { ok: false, message: "The photo upload did not finish. Please choose the photo again." };
  }
  const { data, error } = await supabase.rpc("shop_place_custom_request", {
    p_name: contact.name,
    p_phone: contact.phone,
    p_town: contact.town,
    p_pickup: contact.pickup,
    p_note: contact.note,
    p_product: input.productId,
    p_quantity: input.quantity,
    p_size: input.size,
    p_colour: input.colour,
    p_print_text: input.printText,
    p_upload_path: input.uploadPath,
  });
  const row = Array.isArray(data) ? data[0] : null;
  if (error || !row) {
    if (error) console.error("[shop] custom request", error.message);
    return { ok: false, message: friendly(error, "Your request couldn't be sent. Please try again.") };
  }
  refreshShop();
  return { ok: true, orderId: row.order_id, reference: row.reference, key: row.access_key, payNow: row.status === "price_set" };
}

/** A one-time link the buyer's browser uses to upload one photo or logo (private bucket, images only, 3 MB). */
export async function createUploadSlot(): Promise<ShopResult<{ path: string; token: string }>> {
  const supabase = createServiceClient();
  // At most 60 buyer uploads an hour in total.
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { data: recent } = await supabase.storage.from("shop-uploads").list("requests", {
    limit: 100,
    sortBy: { column: "created_at", order: "desc" },
  });
  if ((recent ?? []).filter((f) => f.created_at && f.created_at > since).length >= 60) {
    return { ok: false, message: "Photo uploads are busy right now. Send the request without a photo and send it on WhatsApp." };
  }
  const path = `requests/${randomUUID()}.webp`;
  const { data, error } = await supabase.storage.from("shop-uploads").createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[shop] upload slot", error?.message);
    return { ok: false, message: "The photo couldn't be uploaded. You can send it on WhatsApp instead." };
  }
  return { ok: true, path, token: data.token };
}

// ---------------------------------------------------------------------------
// Paystack
// ---------------------------------------------------------------------------

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function paymentReference() {
  return "ZC-" + Array.from(randomBytes(10), (b) => ALPHABET[b % ALPHABET.length]).join("");
}

/** Starts paying an order. The amount always comes from the order in the database. */
export async function startShopPayment(reference: string, key: string): Promise<ShopResult<{ url: string }>> {
  if (!shopPaymentsEnabled()) return { ok: false, message: "Online payment isn't available right now. Please message us on WhatsApp." };
  const supabase = createServiceClient();
  const { data: order } = await supabase
    .from("shop_orders")
    .select("id, reference, access_key, kind, status, paid, total_ghs, customer_name")
    .eq("reference", reference)
    .maybeSingle();
  if (!order || order.access_key !== key) return { ok: false, message: "We couldn't find that order." };
  if (order.paid) return { ok: false, message: "This order is already paid. Thank you!" };
  const payable = order.kind === "ready" ? order.status === "new" : order.status === "price_set";
  if (!payable || order.total_ghs == null) {
    return {
      ok: false,
      message: order.kind === "custom" && order.status === "request" ? "We will set the price after we agree it with you on WhatsApp." : "This order can't be paid online now.",
    };
  }
  const amount = Number(order.total_ghs);
  if (!(amount >= 1)) return { ok: false, message: "This order has no amount to pay yet." };

  // Ready items: make sure they are still in stock before taking money.
  if (order.kind === "ready") {
    const { data: lines } = await supabase.from("shop_order_items").select("product_id, product_name, quantity").eq("order_id", order.id);
    const ids = [...new Set((lines ?? []).map((l) => l.product_id).filter(Boolean))] as string[];
    const { data: stock } = await supabase.from("shop_products").select("id, stock, visible, archived").in("id", ids);
    for (const id of ids) {
      const wanted = (lines ?? []).filter((l) => l.product_id === id).reduce((n, l) => n + l.quantity, 0);
      const p = stock?.find((s) => s.id === id);
      if (!p || p.archived || p.stock < wanted) {
        const name = lines?.find((l) => l.product_id === id)?.product_name ?? "An item";
        return { ok: false, message: `${name} is sold out now, so this order can't be paid. Please message us on WhatsApp.` };
      }
    }
  }

  const ref = paymentReference();
  const { error } = await supabase.from("shop_payments").insert({ reference: ref, order_id: order.id, amount_ghs: amount });
  if (error) {
    console.error("[shop] payment insert", error.message);
    return { ok: false, message: "Payment couldn't be started. Please try again." };
  }
  try {
    const url = await initializeTransaction({
      email: (process.env.PAYSTACK_RECEIPT_EMAIL ?? "").trim(),
      amountGhs: amount,
      reference: ref,
      callbackUrl: `${siteUrl()}${CLASSIC_PATH}/paid`,
      metadata: {
        purpose: "classic_order",
        order: order.reference,
        custom_fields: [{ display_name: "ARUKAH CLASSIC order", variable_name: "order", value: order.reference }],
      },
    });
    return { ok: true, url };
  } catch (error) {
    console.error("[shop] initialize", error instanceof Error ? error.message : error);
    return { ok: false, message: "Payment couldn't be started. Please try again." };
  }
}

export type ShopConfirm = { state: "paid"; reference: string; key: string } | { state: "pending" | "failed" | "unknown" };

/**
 * Asks Paystack directly whether the payment succeeded, checks the exact amount
 * and currency, and records it once. Safe to call many times (return page and webhook).
 */
export async function confirmShopPayment(reference: string): Promise<ShopConfirm> {
  if (!/^ZC-[A-Z0-9]{10}$/.test(reference) || !shopPaymentsEnabled()) return { state: "unknown" };
  const supabase = createServiceClient();
  const { data: payment } = await supabase
    .from("shop_payments")
    .select("id, order_id, amount_ghs, status")
    .eq("reference", reference)
    .maybeSingle();
  if (!payment) return { state: "unknown" };
  const { data: order } = await supabase.from("shop_orders").select("reference, access_key").eq("id", payment.order_id).maybeSingle();
  if (!order) return { state: "unknown" };
  if (payment.status === "success") return { state: "paid", reference: order.reference, key: order.access_key };

  let tx;
  try {
    tx = await verifyTransaction(reference);
  } catch (error) {
    console.error("[shop] verify", error instanceof Error ? error.message : error);
    return { state: "pending" };
  }

  if (tx.status === "success") {
    if (tx.currency !== "GHS" || tx.amountPesewas !== toPesewas(Number(payment.amount_ghs)) || tx.reference !== reference) {
      console.error("[shop] amount/currency mismatch", reference, tx.currency, tx.amountPesewas);
      return { state: "failed" };
    }
    const { data: recorded, error } = await supabase.rpc("shop_record_payment", {
      p_reference: reference,
      p_txid: tx.id,
      p_channel: tx.channel,
      p_fees: tx.feesPesewas != null ? tx.feesPesewas / 100 : null,
      p_paid_at: tx.paidAt ?? new Date().toISOString(),
    });
    if (error) {
      console.error("[shop] record payment", error.message);
      return { state: "pending" };
    }
    if (recorded === true) {
      refreshShop();
      await notifyOwner(payment.order_id, "paid");
    }
    return { state: "paid", reference: order.reference, key: order.access_key };
  }

  if (tx.status === "failed" || tx.status === "abandoned") {
    await supabase
      .from("shop_payments")
      .update({ status: tx.status, updated_at: new Date().toISOString() })
      .eq("id", payment.id)
      .eq("status", "pending");
    return { state: "failed" };
  }
  return { state: "pending" };
}

// ---------------------------------------------------------------------------
// The buyer's order page
// ---------------------------------------------------------------------------

export interface BuyerOrder {
  reference: string;
  key: string;
  kind: "ready" | "custom";
  status: OrderStatus;
  paymentMethod: "online" | "delivery";
  name: string;
  town: string;
  pickup: string;
  printText: string;
  total: number | null;
  paid: boolean;
  stockShort: boolean;
  createdAt: string;
  items: { name: string; size: string; colour: string; quantity: number; unit: number | null; line: number | null }[];
}

export async function getBuyerOrder(reference: string, key: string): Promise<BuyerOrder | null> {
  if (!/^AC-[A-Z0-9]{6}$/.test(reference) || !/^[A-Za-z0-9]{24}$/.test(key)) return null;
  const supabase = createServiceClient();
  const { data: o } = await supabase
    .from("shop_orders")
    .select("id, reference, access_key, kind, status, payment_method, customer_name, town, pickup, print_text, total_ghs, paid, stock_short, created_at")
    .eq("reference", reference)
    .maybeSingle();
  if (!o || o.access_key !== key) return null;
  const { data: items } = await supabase
    .from("shop_order_items")
    .select("product_name, size, colour, quantity, unit_price_ghs, line_total_ghs")
    .eq("order_id", o.id);
  return {
    reference: o.reference,
    key: o.access_key,
    kind: o.kind,
    status: o.status,
    paymentMethod: o.payment_method,
    name: o.customer_name,
    town: o.town,
    pickup: o.pickup,
    printText: o.print_text,
    total: o.total_ghs == null ? null : Number(o.total_ghs),
    paid: o.paid,
    stockShort: o.stock_short,
    createdAt: o.created_at,
    items: (items ?? []).map((i) => ({
      name: i.product_name,
      size: i.size,
      colour: i.colour,
      quantity: i.quantity,
      unit: i.unit_price_ghs == null ? null : Number(i.unit_price_ghs),
      line: i.line_total_ghs == null ? null : Number(i.line_total_ghs),
    })),
  };
}

/** Finds an order by its reference and the buyer's phone number; returns the order page link. */
export async function findOrderLink(reference: string, phone: string): Promise<string | null> {
  if (!/^AC-[A-Z0-9]{6}$/.test(reference) || phoneKey(phone).length < 9) return null;
  const supabase = createServiceClient();
  const { data: o } = await supabase.from("shop_orders").select("reference, access_key, phone").eq("reference", reference).maybeSingle();
  if (!o || phoneKey(o.phone) !== phoneKey(phone)) return null;
  return orderLink(o.reference, o.access_key);
}

// ---------------------------------------------------------------------------
// Email to the owner
// ---------------------------------------------------------------------------

function ownerEmail() {
  const candidates = [process.env.SHOP_ORDERS_EMAIL, process.env.PAYSTACK_RECEIPT_EMAIL, process.env.GMAIL_USER];
  return candidates.map((c) => (c ?? "").trim()).find((c) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) ?? "";
}

export async function notifyOwner(orderId: string, event: "new" | "paid") {
  try {
    const to = ownerEmail();
    if (!to || !mailReady()) return;
    const supabase = createServiceClient();
    const { data: o } = await supabase
      .from("shop_orders")
      .select("id, reference, kind, status, payment_method, customer_name, phone, town, pickup, customer_note, print_text, upload_path, total_ghs, amount_paid_ghs, stock_short")
      .eq("id", orderId)
      .maybeSingle();
    if (!o) return;
    const { data: items } = await supabase.from("shop_order_items").select("product_name, size, colour, quantity, line_total_ghs").eq("order_id", orderId);
    const lines = (items ?? []).map(
      (i) =>
        `- ${i.quantity} × ${i.product_name}${i.size ? `, size ${i.size}` : ""}${i.colour ? `, ${i.colour}` : ""}${i.line_total_ghs != null ? `: ${formatCedis(Number(i.line_total_ghs))}` : ""}`,
    );
    const what =
      event === "paid"
        ? `Payment received for order ${o.reference}: ${formatCedis(Number(o.amount_paid_ghs ?? 0))}.`
        : o.kind === "custom" && o.status === "price_set"
          ? `New order ${o.reference} for a fixed-price personalised item. The buyer is paying online; start work once it shows Paid.`
          : o.kind === "custom"
            ? `New custom order request ${o.reference}. Agree the price with the buyer on WhatsApp, then set it in the admin.`
          : o.payment_method === "delivery"
            ? `New order ${o.reference}: pay on delivery.`
            : `New order ${o.reference}: the buyer chose to pay online now.`;
    const body = [
      what,
      o.stock_short ? "Warning: the order was paid, but there was not enough stock left. Contact the buyer." : "",
      lines.join("\n"),
      [
        o.total_ghs != null ? `Total: ${formatCedis(Number(o.total_ghs))}` : "Total: price to be agreed",
        `Status: ${STATUS_LABELS[o.status as OrderStatus] ?? o.status}`,
        `Name: ${o.customer_name}`,
        `Phone: ${o.phone}`,
        `Town: ${o.town}`,
        o.pickup ? `Bus or courier: ${o.pickup}` : "",
        o.print_text ? `To print: ${o.print_text}` : "",
        o.upload_path ? "Photo or logo: uploaded (open the order to see it)" : "",
        o.customer_note ? `Note: ${o.customer_note}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      `Open the order: ${siteUrl()}/admin/shop/orders/${o.id}`,
    ]
      .filter(Boolean)
      .join("\n\n");
    await sendMail(to, event === "paid" ? `Paid: ${o.reference}` : `New order: ${o.reference}`, body, CLASSIC_MAIL);
  } catch (error) {
    console.error("[shop] owner email", error instanceof Error ? error.message : error);
  }
}

