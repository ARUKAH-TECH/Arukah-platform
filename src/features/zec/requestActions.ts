"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import {
  db,
  endAllSessions,
  hashSecret,
  logActivity,
  normaliseZivaId,
  notify,
  randomCode,
  recordAttempt,
  requireLearner,
  tooManyAttempts,
} from "@/server/zec/core";
import type { FormState } from "@/features/zec/actions";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const UUID = /^[0-9a-f-]{36}$/;

/** Learner: ask for a correction of school or class. */
export async function requestCorrection(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireLearner();
  const school = text(f, "school").replace(/\s+/g, " ");
  const classId = text(f, "class");
  const detail = text(f, "detail").slice(0, 600);
  if (!school && !classId) return { error: "Enter the correct school or choose the correct class." };
  if (school && (school.length < 2 || school.length > 120)) return { error: "Enter the school name in full." };
  if (classId && !UUID.test(classId)) return { error: "Choose a class." };
  const { count } = await db().from("zec_requests").select("id", { count: "exact", head: true }).eq("learner_id", me.id).eq("status", "pending");
  if ((count ?? 0) >= 3) return { error: "You already have requests waiting. Please wait for ZIVA to answer them." };
  const { error } = await db()
    .from("zec_requests")
    .insert({ learner_id: me.id, kind: "correction", new_school: school || null, new_class_id: classId || null, detail });
  if (error) return { error: "Something went wrong. Please try again." };
  await logActivity(me.id, "learner", "correction requested");
  revalidatePath("/zec/home");
  return { ok: "Your correction request has been sent. You will see the answer in your notifications." };
}

/** Learner: ask for the account and all its records to be deleted. */
export async function requestDeletion(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireLearner();
  if (text(f, "confirm").toUpperCase() !== "DELETE") return { error: 'Type DELETE in capital letters to confirm.' };
  const { count } = await db().from("zec_requests").select("id", { count: "exact", head: true }).eq("learner_id", me.id).eq("kind", "deletion").eq("status", "pending");
  if (count) return { error: "Your deletion request is already waiting for ZIVA." };
  const { error } = await db().from("zec_requests").insert({ learner_id: me.id, kind: "deletion", detail: text(f, "detail").slice(0, 600) });
  if (error) return { error: "Something went wrong. Please try again." };
  await logActivity(me.id, "learner", "deletion requested");
  revalidatePath("/zec/home");
  return { ok: "Your request has been sent. ZIVA will review it." };
}

/** Anyone who lost both password and recovery code: ask ZIVA for help (no sign-in). */
export async function requestPasswordHelp(_: FormState, f: FormData): Promise<FormState> {
  const zivaId = normaliseZivaId(text(f, "ziva"));
  const detail = text(f, "detail").slice(0, 600);
  if (!zivaId) return { error: "Enter your ZEC ID, for example ZEC/26/0001." };
  if (detail.length < 5) return { error: "Tell ZIVA your school and class so they can check it is you." };
  if (await tooManyAttempts("password-help", 10, 60)) return { error: "Too many requests. Please try again later." };
  await recordAttempt("password-help", false); // counts every request towards the limit
  const { data: l } = await db().from("zec_learners").select("id, status").eq("ziva_id", zivaId).maybeSingle();
  // Same answer whether or not the ID exists, so IDs cannot be tested here.
  if (l && ["approved", "inactive"].includes(l.status)) {
    const { count } = await db().from("zec_requests").select("id", { count: "exact", head: true }).eq("learner_id", l.id).eq("kind", "password_reset").eq("status", "pending");
    if (!count) {
      await db().from("zec_requests").insert({ learner_id: l.id, kind: "password_reset", detail });
      await logActivity(l.id, "learner", "password help requested");
    }
  }
  return { ok: "Your request has been sent. Contact ZIVA so they can confirm it is you and give you a reset code." };
}

export type DecideState = { error?: string; code?: string; done?: string } | undefined;

/** Admin: approve or reject a request. A password-help approval shows a one-time reset code. */
export async function decideRequest(_: DecideState, f: FormData): Promise<DecideState> {
  await requireAdmin();
  const id = text(f, "id");
  const decision = text(f, "decision");
  const note = text(f, "note").slice(0, 300);
  if (!UUID.test(id) || !["approve", "reject"].includes(decision)) return { error: "Unknown request." };
  const s = db();
  const { data: req } = await s.from("zec_requests").select("id, kind, learner_id, new_school, new_class_id, status").eq("id", id).single();
  if (!req || req.status !== "pending") return { error: "This request has already been answered." };
  const close = (status: string) =>
    s.from("zec_requests").update({ status, admin_note: note, decided_at: new Date().toISOString() }).eq("id", id).eq("status", "pending");

  if (decision === "reject") {
    await close("rejected");
    const what = req.kind === "correction" ? "correction" : req.kind === "deletion" ? "account deletion" : "password help";
    await notify(req.learner_id, `Your ${what} request was not approved`, note);
    await logActivity(req.learner_id, "admin", `${req.kind} request rejected`, { note });
    revalidatePath("/admin/zec", "layout");
    return { done: "Rejected." };
  }

  if (req.kind === "correction") {
    const patch: Record<string, string> = {};
    if (req.new_school) patch.school = req.new_school;
    if (req.new_class_id) patch.class_id = req.new_class_id;
    const { error } = await s.from("zec_learners").update(patch).eq("id", req.learner_id);
    if (error) return { error: "Could not apply the correction." };
    await close("approved");
    await notify(req.learner_id, "Your correction was approved", "Your account details have been updated.");
    await logActivity(req.learner_id, "admin", "correction approved", patch);
  } else if (req.kind === "password_reset") {
    const code = `${randomCode(4)}-${randomCode(4)}-${randomCode(4)}`;
    await s.from("zec_learners").update({ recovery_hash: await hashSecret(code) }).eq("id", req.learner_id);
    await endAllSessions(req.learner_id);
    await close("approved");
    await logActivity(req.learner_id, "admin", "password reset authorised");
    revalidatePath("/admin/zec", "layout");
    return { code, done: "Approved." };
  } else if (req.kind === "deletion") {
    const { data: who } = await s.from("zec_learners").select("ziva_id").eq("id", req.learner_id).single();
    await close("approved");
    // Removes the learner and, through the database links, every learner-specific
    // record: attempts, answers, marks, results, requests, notifications, sessions,
    // referral codes and activity. Shared questions and papers are untouched.
    const { error } = await s.from("zec_learners").delete().eq("id", req.learner_id);
    if (error) return { error: "Could not delete the account." };
    await s.from("zec_deletions").insert({ learner_id: req.learner_id });
    // Sign-in attempt records that name this learner's ZEC ID or account.
    if (who?.ziva_id) await s.from("zec_login_attempts").delete().like("key", `%:${who.ziva_id}`);
    await s.from("zec_login_attempts").delete().like("key", `%:${req.learner_id}`);
  }
  revalidatePath("/admin/zec", "layout");
  return { done: "Approved." };
}

export async function markNotificationsRead() {
  const me = await requireLearner();
  await db().from("zec_notifications").update({ read_at: new Date().toISOString() }).eq("learner_id", me.id).is("read_at", null);
  revalidatePath("/zec/home");
}

export async function markAlertsRead() {
  await requireAdmin();
  await db().from("zec_admin_alerts").update({ read_at: new Date().toISOString() }).is("read_at", null);
  revalidatePath("/admin/zec", "layout");
}

/**
 * Admin: gives a learner a new temporary password straight away (shown once to the Director, never stored in clear).
 * The learner signs in with it and should change it in My account. All their open sessions are ended.
 */
export async function resetLearnerPassword(_: { error?: string; ok?: string } | undefined, f: FormData): Promise<{ error?: string; ok?: string }> {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return { error: "Unknown learner." };
  const s = db();
  const { data: l } = await s.from("zec_learners").select("ziva_id, status").eq("id", id).maybeSingle();
  if (!l?.ziva_id) return { error: "Unknown learner." };
  // Easy to read out and type on a phone: 6 characters without 0/O or 1/I.
  const temp = randomCode(6);
  await s.from("zec_learners").update({ password_hash: await hashSecret(temp) }).eq("id", id);
  await endAllSessions(id);
  // Clear failed sign-in counts so the learner is not locked out.
  await s.from("zec_login_attempts").delete().eq("key", `login:${l.ziva_id}`);
  await notify(id, "Your password was reset", "ZIVA gave you a new password. Please change it in My account to one you will remember.");
  await logActivity(id, "admin", "password reset by the Director");
  return { ok: `New password for ${l.ziva_id}: ${temp}  (shown only now: give it to the learner)` };
}

/** Admin: add or correct a learner's private full name. */
export async function setLearnerName(_: { error?: string; ok?: string } | undefined, f: FormData): Promise<{ error?: string; ok?: string }> {
  await requireAdmin();
  const id = text(f, "id");
  const name = text(f, "full_name").replace(/\s+/g, " ");
  if (!UUID.test(id)) return { error: "Unknown learner." };
  if (name.length > 100 || (name && name.length < 3)) return { error: "Enter the full name." };
  await db().from("zec_learners").update({ full_name: name }).eq("id", id);
  await logActivity(id, "admin", "name corrected by the Director");
  revalidatePath("/admin/zec/learners");
  return { ok: "Saved." };
}
