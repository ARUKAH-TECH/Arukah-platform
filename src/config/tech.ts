// ARUKAH TECH page settings: contact number and services.
// ZIVARUKAH VENTURES business line (MTN merchant, WhatsApp + calls), from 24 Dec 2026. Same number as ARUKAH CLASSIC.

export const TECH_NAME = "ARUKAH TECH";
export const TECH_PHONE_DISPLAY = "059 534 8667";
export const TECH_PHONE_TEL = "tel:+233595348667";
const TECH_WHATSAPP = "https://wa.me/233595348667";

/** A WhatsApp chat with ARUKAH TECH, with the message already started. */
export function techWhatsApp(text: string) {
  return `${TECH_WHATSAPP}?text=${encodeURIComponent(text)}`;
}

/** Services on /tech. Every one says "Ask for price": prices are agreed per client. */
export const TECH_SERVICES: { icon: string; title: string; text: string }[] = [
  { icon: "🌐", title: "Business websites", text: "A professional website that brings customers to your business." },
  { icon: "⛪", title: "Church websites", text: "Sermons, events, giving and contact, all in one place." },
  { icon: "🏫", title: "School websites", text: "Admissions, news, gallery and contact for parents." },
  { icon: "🛒", title: "Online shops", text: "Sell online with Mobile Money or card payment and delivery tracking." },
  { icon: "📋", title: "Church management systems", text: "Members, attendance, offerings and reports, kept safe online." },
  { icon: "📚", title: "School management systems", text: "Learners, results, report cards and fees in one system." },
  { icon: "📊", title: "Business management systems", text: "Sales, stock, staff and daily reports for your business." },
  { icon: "📱", title: "Web and phone apps", text: "Apps that install on any phone and work even on old phones." },
  { icon: "🛠️", title: "Fix or improve my website", text: "Repairs, new pages, faster loading and updates." },
  { icon: "🖨️", title: "Printing works", text: "All kinds of printing: banners, stickers, flyers, posters and car branding, designed and printed for you." },
];

/** Words that move across the top of /tech. */
export const TECH_MOVING_ITEMS = [
  "Websites",
  "Online shops",
  "Church management systems",
  "School management systems",
  "Business systems",
  "Web and phone apps",
  "Mobile Money payments",
  "Website repairs",
  "Banners and stickers",
  "Car branding",
];
