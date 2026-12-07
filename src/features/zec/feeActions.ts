"use server";

import { redirect } from "next/navigation";
import { requireLearner } from "@/server/zec/core";
import { startFee } from "@/server/zec/fees";

/** Opens Paystack for one month's fee. The amount comes from the database, never the browser. */
export async function payFee() {
  const me = await requireLearner();
  const r = await startFee(me.id, me.ziva_id);
  if (!r.ok) redirect(`/zec/home?tab=exams&feeproblem=${encodeURIComponent(r.message)}`);
  redirect(r.url);
}
