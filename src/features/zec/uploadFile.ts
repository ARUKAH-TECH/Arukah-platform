"use client";

import { createClient } from "@/lib/supabase/browser";
import { resize } from "@/lib/resizeImage";
import { cropPhoto } from "@/features/zec/cropPhoto";

// Uploads a chosen file with a one-time ticket.
// Phones (Android Chrome) often fail to send a file picked from WhatsApp, Google Drive, or one still
// open in Word/WPS ("file changed"), and the upload dies before it reaches the server. So the file is
// first copied into memory, then sent, with up to 3 tries on a weak connection.
export async function uploadSigned(path: string, token: string, file: File, contentType?: string): Promise<string | null> {
  let blob: Blob;
  try {
    blob = new Blob([await file.arrayBuffer()], { type: contentType || file.type || "application/octet-stream" });
  } catch {
    return "This phone could not read the file. Close it in Word/WPS, save it to your phone (Downloads or Documents), then choose it again from there.";
  }
  if (!blob.size) return "The file is empty. Choose it again from your phone's Downloads or Documents.";
  let last = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { error } = await createClient().storage.from("zec-files").uploadToSignedUrl(path, token, blob, { contentType: blob.type, upsert: true });
      if (!error) return null;
      last = error.message;
      if (/mime|type|size|large/i.test(last)) return `The file was refused: ${last}`;
    } catch (e) {
      last = e instanceof Error ? e.message : String(e);
    }
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
  return `Upload failed after 3 tries (${last.slice(0, 80) || "no connection"}). Check your internet and try again.`;
}

/** Any photo from the phone (camera HEIC included, where the phone can open it) as a JPEG of at most
 *  2000 px: it uploads fast and every phone can show it. Returns a message if it cannot be used. */
export async function photoAsJpeg(picked: File): Promise<File | string> {
  let file = picked;
  // Samsung/iPhone camera photos are often HEIC, which Chrome cannot open: convert them on the phone first.
  if (isHeic(file)) {
    try {
      file = await heicToJpeg(file);
    } catch (e) {
      console.error("[zec] HEIC conversion failed", e);
      return "This HEIC photo could not be converted on this phone. Take a screenshot of the photo and pick the screenshot, or in Camera → Settings turn off \"High efficiency pictures\".";
    }
  }
  try {
    const { blob } = await resize(file, 2000, 0.85, "image/jpeg");
    return new File([blob], `${picked.name.replace(/\.[a-z0-9]+$/i, "") || "photo"}.jpg`, { type: "image/jpeg" });
  } catch (e) {
    return e instanceof Error ? e.message : "This photo couldn't be opened. Try a screenshot of it.";
  }
}

const isHeic = (f: File) => /heic|heif/i.test(f.type) || /\.(heic|heif)$/i.test(f.name);

// heic2any (libheif in the browser), loaded only when a HEIC photo is picked.
const HEIC2ANY = ["https://cdn.jsdelivr.net/npm/heic2any@0.0.4", "https://cdnjs.cloudflare.com/ajax/libs/heic2any/0.0.4/heic2any.min.js", "https://unpkg.com/heic2any@0.0.4/dist/heic2any.min.js"];
function loadHeic2any(): Promise<(o: { blob: Blob; toType: string; quality: number }) => Promise<Blob | Blob[]>> {
  const w = window as unknown as { heic2any?: (o: { blob: Blob; toType: string; quality: number }) => Promise<Blob | Blob[]> };
  if (w.heic2any) return Promise.resolve(w.heic2any);
  const tryOne = (src: string) =>
    new Promise<NonNullable<typeof w.heic2any>>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = () => (w.heic2any ? resolve(w.heic2any) : reject(new Error("converter missing")));
      s.onerror = () => reject(new Error("could not load"));
      document.head.appendChild(s);
    });
  // Three copies of the converter: if one site is blocked or down, the next one is used.
  return HEIC2ANY.reduce<Promise<NonNullable<typeof w.heic2any>>>((p, src) => p.catch(() => tryOne(src)), Promise.reject(new Error("start")));
}
async function heicToJpeg(file: File): Promise<File> {
  const convert = await loadHeic2any();
  const out = await convert({ blob: file, toType: "image/jpeg", quality: 0.9 });
  const blob = Array.isArray(out) ? out[0] : out;
  return new File([blob], file.name.replace(/\.(heic|heif)$/i, ".jpg"), { type: "image/jpeg" });
}

/** A photo ready for a question: converted to JPEG, then the cropper opens so one diagram can be cut out
 *  of a whole page. Returns a message if it cannot be used or the teacher cancels. */
export async function preparePhoto(file: File, title?: string): Promise<File | string> {
  const jpeg = await photoAsJpeg(file);
  if (typeof jpeg === "string") return jpeg;
  const done = await cropPhoto(jpeg, title);
  return done ?? "Cancelled: no picture was added.";
}
