"use server";

import { redirect } from "next/navigation";
import {
  db,
  endAllSessions,
  endSession,
  hashSecret,
  logActivity,
  normaliseApplicationNo,
  normaliseZivaId,
  passwordProblem,
  randomCode,
  recordAttempt,
  requireLearner,
  startSession,
  tooManyAttempts,
  verifySecret,
} from "@/server/zec/core";

export type FormState = { error?: string; ok?: string; data?: Record<string, string> } | undefined;

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const UUID = /^[0-9a-f-]{36}$/;
const LOCKED = "Too many attempts. Please wait 15 minutes and try again.";

/** Looks up an invitation code for the registration form (shows who invited). */
export async function lookupInvite(code: string): Promise<{ ok: boolean; inviter?: string; message?: string }> {
  const c = code.trim().toUpperCase();
  if (!/^[A-Z0-9-]{6,24}$/.test(c)) return { ok: false, message: "Enter the invitation code exactly as given." };
  if (await tooManyAttempts("invite-lookup", 30, 15)) return { ok: false, message: LOCKED };
  const { data } = await db()
    .from("zec_invite_codes")
    .select("kind, revoked_at, zec_academic_years(is_active), owner:zec_learners!zec_invite_codes_owner_fk(ziva_id, status)")
    .eq("code", c)
    .maybeSingle();
  const row = data as unknown as { kind: string; revoked_at: string | null; zec_academic_years: { is_active: boolean } | null; owner: { ziva_id: string; status: string } | null } | null;
  const valid =
    row && !row.revoked_at && (row.kind === "free" || (row.kind === "general" ? row.zec_academic_years?.is_active : row.owner && ["approved", "inactive"].includes(row.owner.status)));
  if (!valid) {
    await recordAttempt("invite-lookup", false);
    return { ok: false, message: "This invitation code is not valid. Ask the person who invited you for a new one." };
  }
  return {
    ok: true,
    inviter: row.kind === "free" ? "ZIVA EXAMINATION CONSULT (free code: no monthly fee)" : row.kind === "general" ? "ZIVA EXAMINATION CONSULT (general code)" : `Learner ${row.owner!.ziva_id}`,
  };
}

export async function register(_: FormState, f: FormData): Promise<FormState> {
  const school = text(f, "school").replace(/\s+/g, " ");
  const classId = text(f, "class");
  const code = text(f, "code").toUpperCase();
  const password = String(f.get("password") ?? "");
  const confirm = String(f.get("confirm") ?? "");
  const consent = f.get("consent") === "yes";
  const keep = { school, class: classId, code };

  if (school.length < 2 || school.length > 120) return { error: "Enter your school name.", data: keep };
  if (!UUID.test(classId)) return { error: "Choose your class.", data: keep };
  const pwBad = passwordProblem(password);
  if (pwBad) return { error: pwBad, data: keep };
  if (password !== confirm) return { error: "The two passwords are not the same.", data: keep };
  if (!consent) return { error: "Your parent or guardian must agree before you register.", data: keep };
  if (await tooManyAttempts("register", 20, 60)) return { error: LOCKED, data: keep };

  const s = db();
  const { data: inv } = await s
    .from("zec_invite_codes")
    .select("id, kind, revoked_at, owner_learner_id, zec_academic_years(is_active), owner:zec_learners!zec_invite_codes_owner_fk(status)")
    .eq("code", code)
    .maybeSingle();
  const invite = inv as unknown as { id: string; kind: string; revoked_at: string | null; owner_learner_id: string | null; zec_academic_years: { is_active: boolean } | null; owner: { status: string } | null } | null;
  const inviteOk =
    invite && !invite.revoked_at && (invite.kind === "free" || (invite.kind === "general" ? invite.zec_academic_years?.is_active : invite.owner && ["approved", "inactive"].includes(invite.owner.status)));
  if (!inviteOk) {
    await recordAttempt("register", false);
    return { error: "This invitation code is not valid.", data: keep };
  }

  const { data: year } = await s.from("zec_academic_years").select("id").eq("is_active", true).maybeSingle();
  const { data: cls } = await s.from("zec_classes").select("id").eq("id", classId).eq("is_active", true).maybeSingle();
  if (!year) return { error: "Registration is closed at the moment.", data: keep };
  if (!cls) return { error: "Choose your class.", data: keep };

  const password_hash = await hashSecret(password);
  for (let attempt = 0; attempt < 5; attempt++) {
    const application_no = `ZEC-${randomCode(6)}`;
    const { data: row, error } = await s
      .from("zec_learners")
      .insert({
        application_no,
        school,
        class_id: classId,
        academic_year_id: year.id,
        invite_code_id: invite!.id,
        inviter_learner_id: invite!.kind === "referral" ? invite!.owner_learner_id : null,
        password_hash,
        parent_consent: true,
        fee_exempt: invite!.kind === "free",
      })
      .select("id")
      .single();
    if (!error && row) {
      await recordAttempt("register", true);
      await logActivity(row.id, "learner", "applied", { invite: invite!.kind });
      return { ok: application_no };
    }
    if (error && error.code !== "23505") {
      console.error("[zec] register failed", error.message);
      return { error: "Something went wrong. Please try again.", data: keep };
    }
  }
  return { error: "Something went wrong. Please try again.", data: keep };
}

type StatusRow = { id: string; status: string; ziva_id: string | null; password_hash: string; recovery_hash: string | null; reject_reason: string };

/** Application number + password → status. On first look after approval, a recovery code is made and shown once. */
export async function checkStatus(_: FormState, f: FormData): Promise<FormState> {
  const appNo = normaliseApplicationNo(text(f, "application"));
  const password = String(f.get("password") ?? "");
  if (!appNo) return { error: "Enter your application number, for example ZEC-AB12CD." };
  const key = `status:${appNo}`;
  if (await tooManyAttempts(key)) return { error: LOCKED };
  const { data } = await db().from("zec_learners").select("id, status, ziva_id, password_hash, recovery_hash, reject_reason").eq("application_no", appNo).maybeSingle();
  const row = data as StatusRow | null;
  if (!row || !(await verifySecret(password, row?.password_hash))) {
    await recordAttempt(key, false);
    return { error: "Application number or password is not correct." };
  }
  await recordAttempt(key, true);
  if (row.status === "pending") return { ok: "pending" };
  if (row.status === "rejected") return { ok: "rejected", data: { reason: row.reject_reason } };
  const out: Record<string, string> = { ziva: row.ziva_id ?? "" };
  if (!row.recovery_hash) {
    const recovery = `${randomCode(4)}-${randomCode(4)}-${randomCode(4)}`;
    await db().from("zec_learners").update({ recovery_hash: await hashSecret(recovery) }).eq("id", row.id);
    await logActivity(row.id, "learner", "recovery code issued");
    out.recovery = recovery;
  }
  return { ok: row.status === "suspended" ? "suspended" : "approved", data: out };
}

export async function login(_: FormState, f: FormData): Promise<FormState> {
  const zivaId = normaliseZivaId(text(f, "ziva"));
  const password = String(f.get("password") ?? "");
  if (!zivaId) return { error: "Enter your ZIVA ID, for example ZIVA/26/0001." };
  const key = `login:${zivaId}`;
  if (await tooManyAttempts(key)) return { error: LOCKED };
  const { data } = await db().from("zec_learners").select("id, status, password_hash").eq("ziva_id", zivaId).maybeSingle();
  const ok = data ? await verifySecret(password, data.password_hash) : await verifySecret(password, null);
  if (!data || !ok) {
    await recordAttempt(key, false);
    return { error: "ZIVA ID or password is not correct." };
  }
  await recordAttempt(key, true);
  if (data.status === "suspended") return { error: "This account is suspended. Please contact ZIVA." };
  if (data.status !== "approved" && data.status !== "inactive") return { error: "This account cannot sign in." };
  await startSession(data.id);
  await db().from("zec_learners").update({ last_login_at: new Date().toISOString() }).eq("id", data.id);
  await logActivity(data.id, "learner", "signed in");
  redirect("/zec/home");
}

export async function logout() {
  await endSession();
  redirect("/zec");
}

/** ZIVA ID + recovery code → new password. A new recovery code is shown once. */
export async function recover(_: FormState, f: FormData): Promise<FormState> {
  const zivaId = normaliseZivaId(text(f, "ziva"));
  const code = text(f, "recovery").toUpperCase().replace(/\s+/g, "");
  const password = String(f.get("password") ?? "");
  if (!zivaId) return { error: "Enter your ZIVA ID, for example ZIVA/26/0001." };
  const pwBad = passwordProblem(password);
  if (pwBad) return { error: pwBad };
  if (password !== String(f.get("confirm") ?? "")) return { error: "The two passwords are not the same." };
  const key = `recover:${zivaId}`;
  if (await tooManyAttempts(key, 5, 60)) return { error: "Too many attempts. Please wait an hour and try again." };
  const { data } = await db().from("zec_learners").select("id, status, recovery_hash").eq("ziva_id", zivaId).maybeSingle();
  const ok = data?.recovery_hash ? await verifySecret(code, data.recovery_hash) : await verifySecret(code, null);
  if (!data || !ok || !["approved", "inactive"].includes(data.status)) {
    await recordAttempt(key, false);
    return { error: "ZIVA ID or recovery code is not correct." };
  }
  await recordAttempt(key, true);
  const fresh = `${randomCode(4)}-${randomCode(4)}-${randomCode(4)}`;
  await db().from("zec_learners").update({ password_hash: await hashSecret(password), recovery_hash: await hashSecret(fresh) }).eq("id", data.id);
  await endAllSessions(data.id);
  await logActivity(data.id, "learner", "password reset with recovery code");
  return { ok: "reset", data: { recovery: fresh } };
}

export async function changePassword(_: FormState, f: FormData): Promise<FormState> {
  const learner = await requireLearner();
  const current = String(f.get("current") ?? "");
  const password = String(f.get("password") ?? "");
  const pwBad = passwordProblem(password);
  if (pwBad) return { error: pwBad };
  if (password !== String(f.get("confirm") ?? "")) return { error: "The two new passwords are not the same." };
  const key = `change:${learner.id}`;
  if (await tooManyAttempts(key, 5, 15)) return { error: LOCKED };
  const { data } = await db().from("zec_learners").select("password_hash").eq("id", learner.id).single();
  if (!(await verifySecret(current, data?.password_hash))) {
    await recordAttempt(key, false);
    return { error: "Your current password is not correct." };
  }
  await recordAttempt(key, true);
  await db().from("zec_learners").update({ password_hash: await hashSecret(password) }).eq("id", learner.id);
  await endAllSessions(learner.id);
  await startSession(learner.id);
  await logActivity(learner.id, "learner", "changed password");
  return { ok: "Your password has been changed." };
}
