// "Where did you hear about ZEC?" choices (shared by the forms, the server and the admin totals).
export const HEARD_FROM = [
  ["whatsapp", "WhatsApp"],
  ["website", "ZIVARUKAH website"],
  ["tiktok", "TikTok"],
  ["facebook", "Facebook"],
  ["youtube", "YouTube"],
  ["friend", "A friend"],
  ["teacher", "A teacher"],
  ["school", "My school"],
  ["other", "Other"],
] as const;

export const heardFromValue = (v: unknown) => (HEARD_FROM.some(([k]) => k === v) ? String(v) : "");
export const heardFromLabel = (v: string) => HEARD_FROM.find(([k]) => k === v)?.[1] ?? "Not given";
