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
export async function photoAsJpeg(file: File): Promise<File | string> {
  try {
    const { blob } = await resize(file, 2000, 0.85, "image/jpeg");
    return new File([blob], `${file.name.replace(/\.[a-z0-9]+$/i, "") || "photo"}.jpg`, { type: "image/jpeg" });
  } catch (e) {
    return e instanceof Error ? e.message : "This photo couldn't be opened. Try a screenshot of it.";
  }
}

/** A photo ready for a question: converted to JPEG, then the cropper opens so one diagram can be cut out
 *  of a whole page. Returns a message if it cannot be used or the teacher cancels. */
export async function preparePhoto(file: File, title?: string): Promise<File | string> {
  const jpeg = await photoAsJpeg(file);
  if (typeof jpeg === "string") return jpeg;
  const done = await cropPhoto(jpeg, title);
  return done ?? "Cancelled: no picture was added.";
}
