// The website does not collect visitors' personal details while this is
// false: every form (contact, ministry, adverts, book orders, gifts) is
// replaced by WhatsApp / call buttons, and the server refuses form posts.
// The form code is kept so it can be switched back on later — e.g. after
// registering with the Data Protection Commission — by setting this to true
// (and re-granting the database permissions; see the migration
// 20261023200000_forms_off.sql).
export const ONLINE_FORMS_ENABLED = false;

// Contact is the ZIVARUKAH VENTURES business line (MTN merchant, WhatsApp
// Business + calls) from 26 Dec 2026. The founder's personal number is still
// never published. WhatsApp username @Zivarukahventures is reserved but not
// usable yet, so links go to the number.
export const BUSINESS_PHONE_DISPLAY = "059 534 8667";
export const BUSINESS_PHONE_TEL = "tel:+233595348667";
export const WHATSAPP_URL = "https://wa.me/233595348667";
/** How the contact is written on pages, PDFs and photo stamps. */
export const CONTACT_DISPLAY = `WhatsApp ${BUSINESS_PHONE_DISPLAY}`;
export const FORMS_OFF_MESSAGE = `Online forms are closed. Please message us on ${CONTACT_DISPLAY}.`;

export function whatsappLink(text: string) {
  return `${WHATSAPP_URL}?text=${encodeURIComponent(text)}`;
}
