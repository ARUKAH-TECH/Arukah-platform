"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/server/auth";
import { mailReady, sendMail } from "@/server/mail";

/** Sends one test email to the ZEC Gmail itself, so the owner can see that sending works. */
export async function sendTestEmail() {
  await requireAdmin();
  if (!mailReady()) redirect("/admin/zec/settings?mail=missing#email");
  const ok = await sendMail(process.env.GMAIL_USER!.trim(), "Test email from ZEC", "This is a test. If you can read this, ZEC can send emails to teachers by itself.");
  redirect(`/admin/zec/settings?mail=${ok ? "ok" : "fail"}#email`);
}
