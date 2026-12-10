"use server";

import { redirect } from "next/navigation";
import { db, requireLearner } from "@/server/zec/core";
import { startFee } from "@/server/zec/fees";
import { SUBSCRIPTION } from "@/features/zec/policies";

/**
 * Opens Paystack for one month's fee. The amount comes from the database, never the browser.
 * Before paying, the learner (with a parent or guardian) accepts the subscription terms; the acceptance is recorded once per version.
 */
export async function payFee(f: FormData) {
  const me = await requireLearner();
  const s = db();
  const { data: had } = await s
    .from("zec_policy_acceptances")
    .select("id")
    .eq("user_kind", "learner")
    .eq("user_id", me.id)
    .eq("policy_key", SUBSCRIPTION.key)
    .eq("policy_version", SUBSCRIPTION.version)
    .limit(1)
    .maybeSingle();
  if (!had) {
    if (f.get("terms") !== "yes")
      redirect(`/zec/home?tab=exams&feeproblem=${encodeURIComponent("Tick the box to agree to the subscription terms (read them with your parent or guardian) before paying.")}#fee`);
    await s.from("zec_policy_acceptances").insert({
      policy_key: SUBSCRIPTION.key,
      policy_version: SUBSCRIPTION.version,
      user_kind: "learner",
      user_id: me.id,
      reference: me.ziva_id,
      signature: "accepted on the payment page (learner with parent/guardian)",
    });
  }
  const r = await startFee(me.id, me.ziva_id);
  if (!r.ok) redirect(`/zec/home?tab=exams&feeproblem=${encodeURIComponent(r.message)}`);
  redirect(r.url);
}
