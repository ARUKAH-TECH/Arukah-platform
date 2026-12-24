// ARUKAH CLASSIC shop settings shared by the public pages, the server and the admin.

export const CLASSIC_NAME = "ARUKAH CLASSIC";
export const CLASSIC_PATH = "/classic";
export const CLASSIC_TAGLINE = "Home of classic, custom and quality products.";

export type ShopSection = "gift_packages" | "slippers" | "boutique" | "cups_flasks" | "tshirts" | "key_holders" | "frames" | "packaging_boxes" | "poly_bags";
export type ShopKind = "ready" | "custom";

export const SHOP_SECTIONS: { id: ShopSection; label: string; icon: string; blurb: string }[] = [
  { id: "gift_packages", label: "Gift packages", icon: "🎁", blurb: "Personalised gift boxes with your photo and name, ready to give." },
  { id: "slippers", label: "Ghana-made slippers", icon: "🩴", blurb: "Strong, comfortable slippers made in Ghana." },
  { id: "boutique", label: "Boutique", icon: "👗", blurb: "Clothes for men, women and children." },
  { id: "cups_flasks", label: "Custom cups and flasks", icon: "☕", blurb: "Your name, photo or logo on a cup or flask." },
  { id: "tshirts", label: "Custom T-shirts", icon: "👕", blurb: "T-shirts printed for you, your church, school or event." },
  { id: "key_holders", label: "Custom key holders", icon: "🔑", blurb: "Key holders with a name, photo or logo." },
  { id: "frames", label: "Picture frames", icon: "🖼️", blurb: "Plain frames, or frames with your own photo." },
  { id: "packaging_boxes", label: "Packaging boxes", icon: "📦", blurb: "Boxes for gifts, shops and events, plain or with your logo." },
  { id: "poly_bags", label: "Customised poly bags", icon: "🛍️", blurb: "Poly bags printed with your name or logo." },
];

export function sectionLabel(id: string) {
  return SHOP_SECTIONS.find((s) => s.id === id)?.label ?? id;
}

export const ORDER_STATUSES = ["new", "pay_on_delivery", "request", "price_set", "paid", "making", "sent", "delivered", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** What the buyer and the owner see for each status. */
export const STATUS_LABELS: Record<OrderStatus, string> = {
  new: "Waiting for payment",
  pay_on_delivery: "Pay on delivery",
  request: "Request received",
  price_set: "Price set: waiting for payment",
  paid: "Paid",
  making: "Making or packing",
  sent: "Sent",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

/** The steps shown on the buyer's order page. */
export const READY_STEPS: OrderStatus[] = ["new", "paid", "making", "sent", "delivered"];
export const READY_DELIVERY_STEPS: OrderStatus[] = ["pay_on_delivery", "making", "sent", "delivered"];
export const CUSTOM_STEPS: OrderStatus[] = ["request", "price_set", "paid", "making", "sent", "delivered"];

export const DELIVERY_NOTE =
  "We deliver anywhere in Ghana by bus or courier. You pay the delivery cost to the bus or courier when you collect your parcel. No delivery fee is charged online.";

export const PAY_ON_DELIVERY_NOTE = "Pay on delivery is only for ready items. Custom items are paid online after we agree the price on WhatsApp.";

export function formatCedis(amount: number) {
  return `GH₵ ${amount.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** A Ghana phone number as WhatsApp wants it (233…), or null. */
export function whatsappNumber(phone: string): string | null {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith("0")) digits = "233" + digits.slice(1);
  if (digits.length === 9) digits = "233" + digits;
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

/** The last 9 digits, so 0241234567 and +233 24 123 4567 match. */
export function phoneKey(phone: string) {
  return phone.replace(/\D/g, "").slice(-9);
}

export interface ShopPhoto {
  path: string;
  width: number;
  height: number;
}

// ARUKAH CLASSIC shop contact (owner asked for it on the shop, 17 Dec 2026).
export const CLASSIC_PHONE_DISPLAY = "059 534 8667";
export const CLASSIC_PHONE_TEL = "tel:+233595348667";
export const CLASSIC_WHATSAPP = "https://wa.me/233595348667";

/** Opens a WhatsApp chat with the ARUKAH CLASSIC number, message started. */
export function classicWhatsApp(text: string) {
  return `${CLASSIC_WHATSAPP}?text=${encodeURIComponent(text)}`;
}
