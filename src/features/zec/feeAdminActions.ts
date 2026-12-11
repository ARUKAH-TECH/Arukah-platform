"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db, logActivity, randomCode } from "@/server/zec/core";
import { FEE_REF, monthlyFee, newFeeRef, paidNotice } from "@/server/zec/fees";

const UUID = /^[0-9a-f-]{36}$/;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** A free invitation code (e.g. for Paradise Hope School): learners who join with it never pay the monthly fee. */
export async function newFreeCode(f: FormData) {
  await requireAdmin();
  const label = text(f, "label").slice(0, 80);
  if (label.length < 2) return;
  for (let i = 0; i < 5; i++) {
    const { error } = await db().from("zec_invite_codes").insert({ code: `F-${randomCode(6)}`, kind: "free", label });
    if (!error) break;
  }
  await logActivity(null, "admin", "free code created", { label });
  revalidatePath("/admin/zec");
}

export async function revokeFreeCode(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  await db().from("zec_invite_codes").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("kind", "free");
  await logActivity(null, "admin", "free code stopped", { id });
  revalidatePath("/admin/zec");
}

export async function saveFeeAmount(f: FormData) {
  await requireAdmin();
  const v = Number(text(f, "fee"));
  if (!Number.isFinite(v) || v < 1 || v > 1000) return;
  await db().from("zec_settings").upsert({ key: "monthly_fee_ghs", value: Math.round(v * 100) / 100, updated_at: new Date().toISOString() });
  await logActivity(null, "admin", "monthly fee changed", { ghs: v });
  revalidatePath("/admin/zec/fees");
}

/** Makes one learner free (or paying again). */
export async function setFeeExempt(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  const on = text(f, "on") === "1";
  await db().from("zec_learners").update({ fee_exempt: on }).eq("id", id);
  await logActivity(id, "admin", on ? "fee exemption given" : "fee exemption removed");
  revalidatePath("/admin/zec/learners");
}

/** Adds one learner to the protected BECE free group, or removes them. */
export async function setBeceFree(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  const on = text(f, "on") === "1";
  await db().from("zec_learners").update({ bece_free: on }).eq("id", id);
  await logActivity(id, "admin", on ? "added to BECE free group" : "removed from BECE free group");
  revalidatePath("/admin/zec/learners");
  revalidatePath("/admin/zec/fees");
}

/** The last day of free access for the BECE group (set when BECE ends). */
export async function saveBeceFreeUntil(f: FormData) {
  await requireAdmin();
  const v = text(f, "until");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
  // Free through the whole of that day: the stored moment is the start of the next day.
  const next = new Date(Date.parse(`${v}T00:00:00Z`) + 86_400_000).toISOString();
  await db().from("zec_settings").upsert({ key: "bece_free_until", value: next, updated_at: new Date().toISOString() });
  await logActivity(null, "admin", "BECE free end date changed", { last_free_day: v });
  revalidatePath("/admin/zec/fees");
}

/** The day the monthly fee begins (nobody pays before it). */
export async function saveFeesStart(f: FormData) {
  await requireAdmin();
  const v = text(f, "start");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
  await db().from("zec_settings").upsert({ key: "fees_start", value: `${v}T00:00:00Z`, updated_at: new Date().toISOString() });
  await logActivity(null, "admin", "fee start date changed", { start: v });
  revalidatePath("/admin/zec/fees");
}

export type FState = { error?: string; ok?: string } | undefined;

/**
 * Records a Mobile Money payment the Director has checked by hand (e.g. sent straight to the ZEC MoMo number).
 * The MoMo transaction ID must be new, so the same payment cannot be counted twice.
 */
export async function recordManualPayment(_: FState, f: FormData): Promise<FState> {
  await requireAdmin();
  const zid = text(f, "ziva_id").toUpperCase().replace(/\s+/g, "");
  const momo = text(f, "momo_ref").replace(/\s+/g, "").slice(0, 60);
  const note = text(f, "note").slice(0, 200);
  const amount = Number(text(f, "amount"));
  if (!/^ZEC\/\d{2}\/(PS\/)?\d{4,}$/.test(zid)) return { error: "Enter the learner's ZEC ID, for example ZEC/26/0001." };
  if (momo.length < 4) return { error: "Enter the MoMo transaction ID from the SMS." };
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000) return { error: "Enter the amount received." };
  const s = db();
  const fee = await monthlyFee();
  if (amount !== fee) return { error: `The monthly fee is GH₵${fee}. Record one month at a time.` };
  const { data: learner } = await s.from("zec_learners").select("id, ziva_id").eq("ziva_id", zid).maybeSingle();
  if (!learner) return { error: "No learner has that ZEC ID." };
  const { data: dup } = await s.from("zec_fee_payments").select("reference, ziva_id").eq("momo_ref", momo).maybeSingle();
  if (dup) return { error: `This MoMo transaction ID was already recorded (${dup.reference}, ${dup.ziva_id}). Not counted twice.` };
  const reference = newFeeRef();
  const { error } = await s
    .from("zec_fee_payments")
    .insert({ reference, learner_id: learner.id, ziva_id: learner.ziva_id, amount_ghs: amount, method: "manual", momo_ref: momo, note });
  if (error) return { error: `Could not record: ${error.message}` };
  const { error: e2 } = await s.rpc("zec_fee_paid", { p_ref: reference, p_paystack_id: null, p_channel: "momo (verified by Director)", p_fees: 0 });
  if (e2) return { error: `Recorded but not applied: ${e2.message}` };
  await paidNotice(reference);
  await logActivity(learner.id, "admin", "manual MoMo payment verified", { reference, momo_ref: momo, amount });
  revalidatePath("/admin/zec/fees");
  const { data: p } = await s.from("zec_fee_payments").select("period_start").eq("reference", reference).single();
  const month = p?.period_start ? new Date(p.period_start).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }) : "one month";
  return { ok: `Recorded ${reference}: ${learner.ziva_id} paid for ${month}.` };
}

/** Reverses a payment (e.g. refunded or recorded by mistake). Paid time is recalculated; the record stays. */
export async function reversePayment(_: FState, f: FormData): Promise<FState> {
  await requireAdmin();
  const reference = text(f, "reference");
  const reason = text(f, "reason").slice(0, 300);
  if (!FEE_REF.test(reference)) return { error: "Unknown payment." };
  if (reason.length < 5) return { error: "Write the reason for reversing it." };
  const { error } = await db().rpc("zec_fee_reverse", { p_ref: reference, p_reason: reason });
  if (error) return { error: error.message };
  await logActivity(null, "admin", "fee payment reversed", { reference, reason });
  revalidatePath("/admin/zec/fees");
  return { ok: `${reference} reversed.` };
}

/** The first day of BECE for the current candidates (drives the countdown on candidates' pages). */
export async function saveBeceDate(f: FormData) {
  await requireAdmin();
  const v = text(f, "date");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
  await db().from("zec_settings").upsert({ key: "bece_date", value: `${v}T08:00:00Z`, updated_at: new Date().toISOString() });
  await logActivity(null, "admin", "BECE date changed", { date: v });
  revalidatePath("/admin/zec");
  revalidatePath("/zec/home");
}
