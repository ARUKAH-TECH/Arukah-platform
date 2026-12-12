"use client";

import { createClient } from "@/lib/supabase/browser";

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
