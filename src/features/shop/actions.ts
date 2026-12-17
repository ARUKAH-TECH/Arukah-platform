"use server";

import { after } from "next/server";
import {
  createUploadSlot,
  findOrderLink,
  notifyOwner,
  orderLink,
  placeCustomRequest,
  placeReadyOrder,
  shopPaymentsEnabled,
  startShopPayment,
  type BasketLine,
  type Contact,
} from "@/server/shop";

const UUID = /^[0-9a-f-]{36}$/;

function contactFrom(raw: Record<string, unknown>): Contact | string {
  const s = (k: string, max: number) => String(raw[k] ?? "").trim().slice(0, max);
  const contact = { name: s("name", 150), phone: s("phone", 40), town: s("town", 150), pickup: s("pickup", 200), note: s("note", 1000) };
  if (!contact.name) return "Please enter your name.";
  if (!/^[+0-9][0-9 ()-]{6,39}$/.test(contact.phone)) return "Please enter a valid phone (WhatsApp) number.";
  if (!contact.town) return "Please enter your town or region.";
  return contact;
}

export type CheckoutResult = { ok: true; next: string } | { ok: false; message: string };

/** Places an order for ready items. Online: goes straight to Paystack. Pay on delivery: to the order page. */
export async function checkoutReady(input: {
  contact: Record<string, unknown>;
  method: string;
  lines: { productId: string; size: string; colour: string; quantity: number }[];
  website?: string;
}): Promise<CheckoutResult> {
  if (input.website) return { ok: false, message: "Thank you." };
  const contact = contactFrom(input.contact ?? {});
  if (typeof contact === "string") return { ok: false, message: contact };
  const method = input.method === "delivery" ? "delivery" : input.method === "online" ? "online" : null;
  if (!method) return { ok: false, message: "Choose pay online now or pay on delivery." };
  if (method === "online" && !shopPaymentsEnabled()) {
    return { ok: false, message: "Online payment isn't available right now. Please choose pay on delivery." };
  }
  if (!Array.isArray(input.lines) || input.lines.length === 0 || input.lines.length > 30) {
    return { ok: false, message: "Your basket is empty." };
  }
  const lines: BasketLine[] = [];
  for (const l of input.lines) {
    const quantity = Math.floor(Number(l?.quantity));
    if (!UUID.test(String(l?.productId)) || !(quantity >= 1 && quantity <= 50)) return { ok: false, message: "Please check the items in your basket." };
    lines.push({ productId: String(l.productId), size: String(l.size ?? "").slice(0, 40), colour: String(l.colour ?? "").slice(0, 40), quantity });
  }

  const placed = await placeReadyOrder(contact, method, lines);
  if (!placed.ok) return placed;
  const newOrderId = placed.orderId;
  after(() => notifyOwner(newOrderId, "new"));

  const page = orderLink(placed.reference, placed.key);
  if (method === "delivery") return { ok: true, next: page };
  const pay = await startShopPayment(placed.reference, placed.key);
  // If Paystack couldn't open, the order is saved: the buyer can pay from the order page.
  return { ok: true, next: pay.ok ? pay.url : `${page}&pay=retry` };
}

/** Sends an order request for a custom item. */
export async function sendCustomRequest(input: {
  contact: Record<string, unknown>;
  productId: string;
  quantity: number;
  size: string;
  colour: string;
  printText: string;
  uploadPath: string | null;
  website?: string;
}): Promise<CheckoutResult> {
  if (input.website) return { ok: false, message: "Thank you." };
  const contact = contactFrom(input.contact ?? {});
  if (typeof contact === "string") return { ok: false, message: contact };
  const quantity = Math.floor(Number(input.quantity));
  if (!UUID.test(String(input.productId))) return { ok: false, message: "This item is no longer available." };
  if (!(quantity >= 1 && quantity <= 50)) return { ok: false, message: "Choose a quantity between 1 and 50." };
  const uploadPath = input.uploadPath && /^requests\/[0-9a-f-]{36}\.webp$/.test(input.uploadPath) ? input.uploadPath : null;
  if (input.uploadPath && !uploadPath) return { ok: false, message: "The photo upload did not work. Please choose it again." };

  const placed = await placeCustomRequest(contact, {
    productId: String(input.productId),
    quantity,
    size: String(input.size ?? "").slice(0, 40),
    colour: String(input.colour ?? "").slice(0, 40),
    printText: String(input.printText ?? "").trim().slice(0, 500),
    uploadPath,
  });
  if (!placed.ok) return placed;
  const requestId = placed.orderId;
  after(() => notifyOwner(requestId, "new"));
  const page = orderLink(placed.reference, placed.key);
  // Fixed-price items (e.g. gift packages): go straight to payment.
  if (placed.payNow && shopPaymentsEnabled()) {
    const pay = await startShopPayment(placed.reference, placed.key);
    return { ok: true, next: pay.ok ? pay.url : `${page}&pay=retry` };
  }
  return { ok: true, next: page };
}

export async function getUploadSlot() {
  return createUploadSlot();
}

export async function payShopOrder(reference: string, key: string): Promise<CheckoutResult> {
  const ref = String(reference).trim().toUpperCase();
  if (!/^AC-[A-Z0-9]{6}$/.test(ref) || !/^[A-Za-z0-9]{24}$/.test(String(key))) return { ok: false, message: "We couldn't find that order." };
  const pay = await startShopPayment(ref, String(key));
  return pay.ok ? { ok: true, next: pay.url } : pay;
}

export async function lookupShopOrder(reference: string, phone: string): Promise<CheckoutResult> {
  const ref = String(reference).trim().toUpperCase().replace(/\s+/g, "");
  const withDash = /^AC[A-Z0-9]{6}$/.test(ref) ? `AC-${ref.slice(2)}` : ref;
  const link = await findOrderLink(withDash, String(phone));
  return link ? { ok: true, next: link } : { ok: false, message: "We couldn't find an order with that number and phone. Check both and try again." };
}
