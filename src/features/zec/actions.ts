"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  currentLearner,
  db,
  endAllSessions,
  endSession,
  hashSecret,
  logActivity,
  normaliseApplicationNo,
  normaliseZivaId,
  notify,
  passwordProblem,
  randomCode,
  recordAttempt,
  requireLearner,
  startSession,
  tooManyAttempts,
  verifySecret,
  autoTooMany,
  recordAutoMiss,
} from "@/server/zec/core";
import { feesAnnounced, feesStart } from "@/server/zec/fees";
import { heardFromValue } from "@/features/zec/heardFrom";
import { teacherLogin } from "@/features/zec/teacherActions";

export type FormState = { error?: string; ok?: string; data?: Record<string, string> } | undefined;

type Invite = {
  kind: string;
  label: string;
  revoked_at: string | null;
  zec_academic_years: { is_active: boolean } | null;
  owner: { ziva_id: string; status: string } | null;
  teacher: { teacher_no: string | null; status: string } | null;
};

/** Free codes always work; the general code only in the active year; a learner's or teacher's code while their account is active. */
function inviteValid(row: Invite | null): boolean {
  if (!row || row.revoked_at) return false;
  if (row.kind === "free") return true;
  if (row.kind === "general") return Boolean(row.zec_academic_years?.is_active);
  if (row.kind === "teacher") return row.teacher?.status === "approved";
  return Boolean(row.owner && ["approved", "inactive"].includes(row.owner.status));
}

/**
 * A free school code (e.g. PS) only works for learners of that school. The school typed must contain the
 * start of the school's first name word ("paradi…") or its initials ("PHS"). Kept quiet on purpose.
 */
function schoolMatches(label: string, school: string): boolean {
  const words = label.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  if (words.length === 0) return true;
  const typed = school.toLowerCase().replace(/[^a-z]/g, "");
  const initials = words.map((w) => w[0]).join("");
  return typed.includes(words[0].slice(0, 6)) || typed === initials;
}

// One learner, one portal (owner, 12 Dec 2026): the same name at the same school cannot register twice.
// Names match whatever the order of the words ("Lagan Solomon" = "Solomon Lagan"); schools match
// ignoring spelling extras ("Paradise Hope School" = "paradise hope sch." = "PS").
// Hyphens, apostrophes and doubled letters are ignored too ("Serwaah-Adwoa" = "Serwaaah Adwoa").
const nameKey = (n: string) =>
  n
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .replace(/([a-z])\1+/g, "$1")
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(" ");
function schoolKey(sc: string) {
  if (schoolMatches("Paradise Hope School", sc) || /^\s*p\.?\s*s\.?\s*$/i.test(sc)) return "paradise";
  return sc.toLowerCase().replace(/\b(school|sch|schl|basic|jhs|j\.h\.s|the|complex|academy|int(?:ernationa)?l)\b/g, "").replace(/[^a-z0-9]/g, "");
}
/** The ZEC ID of another learner with this name at this school, or null. */
async function sameLearner(fullName: string, school: string, exceptId?: string): Promise<string | null> {
  if (!nameKey(fullName)) return null;
  const { data } = await db().from("zec_learners").select("id, ziva_id, full_name, school").neq("full_name", "").limit(5000);
  const nk = nameKey(fullName);
  const sk = schoolKey(school);
  const hit = (data ?? []).find((l) => l.id !== exceptId && nameKey(l.full_name ?? "") === nk && schoolKey(l.school ?? "") === sk);
  return hit?.ziva_id ?? null;
}

/** Paradise Hope School is at Akrafo-Kokoben, off the Barekese road, Kumasi. Kokoben or Akrafo alone is enough; any other place (Barekese, Asuofua…) only with Kumasi. */
const needsLocation = (label: string) => /paradise/i.test(label);
const locationMatches = (loc: string) => /kokob|akraf|kuma[sz]/i.test(loc.replace(/[^a-z]/gi, ""));

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const UUID = /^[0-9a-f-]{36}$/;
const LOCKED = "Too many attempts. Please wait 15 minutes and try again.";

/** Looks up an invitation code for the registration form (shows who invited). */
export async function lookupInvite(code: string): Promise<{ ok: boolean; inviter?: string; message?: string; askLocation?: boolean }> {
  const c = code.toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z0-9-]{2,24}$/.test(c)) return { ok: false, message: "Enter the invitation code exactly as given." };
  if (await tooManyAttempts("invite-lookup", 30, 15)) return { ok: false, message: LOCKED };
  const { data } = await db()
    .from("zec_invite_codes")
    .select(
      "kind, label, revoked_at, zec_academic_years(is_active), owner:zec_learners!zec_invite_codes_owner_fk(ziva_id, status), teacher:zec_teachers!zec_invite_codes_owner_teacher_id_fkey(teacher_no, status)",
    )
    .eq("code", c)
    .maybeSingle();
  const row = data as unknown as Invite | null;
  const valid = inviteValid(row);
  if (!valid) {
    await recordAttempt("invite-lookup", false);
    return { ok: false, message: "This invitation code is not valid. Ask the person who invited you for a new one." };
  }
  return {
    ok: true,
    askLocation: row!.kind === "free" && needsLocation(row!.label),
    inviter:
      row!.kind === "free"
        ? `Invitation code ${c}`
        : row!.kind === "general"
          ? "ZIVA EXAMINATION CONSULT (general code)"
          : row!.kind === "teacher"
            ? `Teacher ${row!.teacher?.teacher_no ?? ""}`
            : `Learner ${row!.owner!.ziva_id}`,
  };
}

export async function register(_: FormState, f: FormData): Promise<FormState> {
  const fullName = text(f, "full_name").replace(/\s+/g, " ");
  const school = text(f, "school").replace(/\s+/g, " ");
  const location = text(f, "location").replace(/\s+/g, " ").slice(0, 120);
  const classId = text(f, "class");
  const code = text(f, "code").toUpperCase().replace(/\s+/g, "");
  const password = String(f.get("password") ?? "");
  const confirm = String(f.get("confirm") ?? "");
  const consent = f.get("consent") === "yes";
  const keep = { full_name: fullName, school, class: classId, code, location };

  if (fullName.length < 3 || fullName.length > 100 || !fullName.includes(" ")) return { error: "Enter your full name (first name and surname).", data: keep };
  if (school.length < 2 || school.length > 120) return { error: "Enter your school name.", data: keep };
  if (!UUID.test(classId)) return { error: "Choose your class.", data: keep };
  const pwBad = passwordProblem(password);
  if (pwBad) return { error: pwBad, data: keep };
  if (password !== confirm) return { error: "The two passwords are not the same.", data: keep };
  if (!consent) return { error: "Your parent or guardian must agree before you register.", data: keep };
  const heardFrom = heardFromValue(f.get("heard_from"));
  if (!heardFrom) return { error: "Choose where you heard about ZEC.", data: keep };
  if (await tooManyAttempts("register", 20, 60)) return { error: LOCKED, data: keep };
  if (await sameLearner(fullName, school))
    return {
      error: "A learner with this name at this school is already registered. Each learner has only one ZEC account: sign in with your ZEC ID instead. Forgot your password? Ask ZIVA to reset it.",
      data: keep,
    };

  const s = db();
  const { data: inv } = await s
    .from("zec_invite_codes")
    .select(
      "id, kind, label, revoked_at, owner_learner_id, owner_teacher_id, zec_academic_years(is_active), owner:zec_learners!zec_invite_codes_owner_fk(ziva_id, status), teacher:zec_teachers!zec_invite_codes_owner_teacher_id_fkey(teacher_no, status)",
    )
    .eq("code", code)
    .maybeSingle();
  const invite = inv as unknown as (Invite & { id: string; owner_learner_id: string | null; owner_teacher_id: string | null }) | null;
  const inviteOk = inviteValid(invite);
  if (!inviteOk) {
    await recordAttempt("register", false);
    return { error: "This invitation code is not valid.", data: keep };
  }

  if (invite!.kind === "free" && (!schoolMatches(invite!.label, school) || (needsLocation(invite!.label) && !locationMatches(location)))) {
    await recordAttempt("register", false);
    return { error: "This invitation code is not valid.", data: keep };
  }

  // Anyone (any code) who writes Paradise Hope School must say where the school is.
  const paradise = schoolMatches("Paradise Hope School", school);
  if (paradise && location.length < 2) return { error: "Enter where your school is (town and city).", data: keep };

  // Owner, 11 Dec 2026: a Paradise Hope learner who registers with another code (the general link, a friend's or a
  // teacher's code) and gives the school's location (Akrafo-Kokoben, Kumasi) is put in the Paradise Hope group at once:
  // PS ZEC ID. With the general code, the PS code is recorded as their invitation; with a personal code, the inviter keeps the credit.
  let psInvite: { id: string } | null = null;
  if (invite!.kind !== "free" && paradise && locationMatches(location)) {
    const { data: ps } = await s.from("zec_invite_codes").select("id, label").eq("kind", "free").is("revoked_at", null).ilike("label", "%paradise%").limit(1).maybeSingle();
    psInvite = ps ? { id: ps.id } : null;
  }
  const isPs = invite!.kind === "free" || Boolean(psInvite);

  const { data: year } = await s.from("zec_academic_years").select("id").eq("is_active", true).maybeSingle();
  const { data: cls } = await s.from("zec_classes").select("id, code").eq("id", classId).eq("is_active", true).maybeSingle();
  if (!year) return { error: "Registration is closed at the moment.", data: keep };
  if (!cls) return { error: "Choose your class.", data: keep };

  const password_hash = await hashSecret(password);
  for (let attempt = 0; attempt < 5; attempt++) {
    const application_no = `ZEC-${randomCode(6)}`;
    const { data: row, error } = await s
      .from("zec_learners")
      .insert({
        application_no,
        full_name: fullName,
        school,
        school_location: invite!.kind === "free" || paradise ? location : "",
        class_id: classId,
        academic_year_id: year.id,
        invite_code_id: psInvite && invite!.kind === "general" ? psInvite.id : invite!.id,
        inviter_learner_id: invite!.kind === "referral" ? invite!.owner_learner_id : null,
        inviter_teacher_id: invite!.kind === "teacher" ? invite!.owner_teacher_id : null,
        password_hash,
        parent_consent: true,
        heard_from: heardFrom,
        // Paradise Hope (PS code) learners keep the PS numbers. From fees start everybody pays (owner, 10 Dec 2026),
        // except the current BECE candidates: B9 learners who join before fees start stay free until BECE ends.
        is_ps: isPs,
        bece_free: cls.code === "B9" && Date.now() < (await feesStart()).getTime(),
      })
      .select("id")
      .single();
    if (!error && row) {
      await recordAttempt("register", true);
      await logActivity(row.id, "learner", "applied", { invite: invite!.kind, paradise_hope_added: Boolean(psInvite) });
      // The system approves every learner at once: ZEC ID, invitation code and a one-time recovery code.
      const { data: zid, error: e2 } = await s.rpc("zec_approve", { p_learner: row.id });
      if (e2 || !zid) {
        console.error("[zec] auto-approve failed", e2?.message);
        return { ok: application_no, data: { pending: "1" } };
      }
      const recovery = `${randomCode(4)}-${randomCode(4)}-${randomCode(4)}`;
      await s.from("zec_learners").update({ recovery_hash: await hashSecret(recovery) }).eq("id", row.id);
      await notify(row.id, "Welcome to ZEC", `Your ZEC ID is ${zid}. Keep your recovery code safe.`, "/zec/home");
      const start = await feesStart();
      return {
        ok: String(zid),
        data: {
          recovery,
          free: "",
          // Only once fees have started: tell a new learner to pay before the first examination.
          payNow: Date.now() >= start.getTime() ? "1" : "",
          // Fees are announced to learners only from the announcement date (1 May 2027).
          feesFrom: Date.now() < start.getTime() && (await feesAnnounced()) ? start.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Accra" }) : "",
        },
      };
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
  const typed = text(f, "ziva");
  const password = String(f.get("password") ?? "");
  // auto = 1: a quiet try while the password is typed. A wrong password then shows nothing and uses a separate limit.
  const auto = f.get("auto") === "1";
  // One sign-in box for learners and teachers (owner, 12 Dec 2026): an email address or a
  // teacher ID (ZEC/TEE/…) signs a teacher in; a ZEC ID signs a learner in.
  const asTeacher = async (email: string) => {
    const tf = new FormData();
    tf.set("email", email);
    tf.set("password", password);
    if (auto) tf.set("auto", "1");
    return teacherLogin(undefined, tf);
  };
  if (typed.includes("@")) return asTeacher(typed);
  if (/^\s*ZEC\s*\/\s*TEE\s*\//i.test(typed)) {
    const { data: t } = await db().from("zec_teachers").select("email").ilike("teacher_no", typed.replace(/\s+/g, "")).maybeSingle();
    if (!t?.email) return auto ? { error: "" } : { error: "There is no teacher with that teacher ID. Teachers can also sign in with their Gmail address." };
    return asTeacher(t.email);
  }
  let zivaId = normaliseZivaId(typed);
  // The Director's monitoring account signs in with its name (e.g. "Justice") instead of a ZEC ID.
  if (!zivaId && /^[a-z]{3,30}$/i.test(text(f, "ziva"))) {
    const { data: mon } = await db().from("zec_learners").select("ziva_id").eq("is_monitor", true).ilike("full_name", text(f, "ziva")).maybeSingle();
    if (mon?.ziva_id) zivaId = mon.ziva_id;
    // …and the Director's monitoring teacher account with its name (e.g. "Zivarukah").
    else {
      const { data: tmon } = await db().from("zec_teachers").select("email").eq("is_monitor", true).ilike("full_name", typed).maybeSingle();
      if (tmon?.email) return asTeacher(tmon.email);
    }
  }
  if (!zivaId && auto) return { error: "" };
  if (!zivaId) return { error: "Enter your ZEC ID (learners, e.g. ZEC/26/PS/0001) or your Gmail address (teachers)." };
  const key = `login:${zivaId}`;
  if (auto && (await autoTooMany(key))) return { error: "" };
  if (await tooManyAttempts(key)) return { error: auto ? "" : LOCKED };
  const { data } = await db().from("zec_learners").select("id, status, password_hash").eq("ziva_id", zivaId).maybeSingle();
  const ok = data ? await verifySecret(password, data.password_hash) : await verifySecret(password, null);
  if (auto && (!data || !ok)) {
    await recordAutoMiss(key);
    return { error: "" };
  }
  if (!data || !ok) {
    await recordAttempt(key, false);
    // Paradise Hope learners often forget the "PS" in their ID: say so instead of "wrong password".
    if (!data && !zivaId.includes("/PS/")) {
      const ps = zivaId.replace(/^ZEC\/(\d{2})\//, "ZEC/$1/PS/");
      const { data: hasPs } = await db().from("zec_learners").select("id").eq("ziva_id", ps).maybeSingle();
      if (hasPs) return { error: `There is no learner ${zivaId}. Paradise Hope learners' IDs have PS in them: did you mean ${ps}?` };
    }
    return { error: "ZEC ID or password is not correct. Check your ZEC ID (Paradise Hope IDs look like ZEC/26/PS/0001), or tap \"Forgot your password?\"." };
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

/** ZEC ID + recovery code → new password. A new recovery code is shown once. */
export async function recover(_: FormState, f: FormData): Promise<FormState> {
  const zivaId = normaliseZivaId(text(f, "ziva"));
  const code = text(f, "recovery").toUpperCase().replace(/\s+/g, "");
  const password = String(f.get("password") ?? "");
  if (!zivaId) return { error: "Enter your ZEC ID, for example ZEC/26/0001." };
  const pwBad = passwordProblem(password);
  if (pwBad) return { error: pwBad };
  if (password !== String(f.get("confirm") ?? "")) return { error: "The two passwords are not the same." };
  const key = `recover:${zivaId}`;
  if (await tooManyAttempts(key, 5, 60)) return { error: "Too many attempts. Please wait an hour and try again." };
  const { data } = await db().from("zec_learners").select("id, status, recovery_hash").eq("ziva_id", zivaId).maybeSingle();
  const ok = data?.recovery_hash ? await verifySecret(code, data.recovery_hash) : await verifySecret(code, null);
  if (!data || !ok || !["approved", "inactive"].includes(data.status)) {
    await recordAttempt(key, false);
    return { error: "ZEC ID or recovery code is not correct." };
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

/** Learner: add or correct their own full name (private: only the learner and the Director see it). */
export async function saveMyName(_: FormState, f: FormData): Promise<FormState> {
  // Not requireLearner: learners without a name are sent here to add it.
  const me = await currentLearner();
  if (!me) redirect("/zec?signin=1");
  const name = text(f, "full_name").replace(/\s+/g, " ");
  if (name.length < 3 || name.length > 100 || !name.includes(" ")) return { error: "Enter your full name (first name and surname)." };
  const other = await sameLearner(name, me.school, me.id);
  if (other) return { error: `A learner with this name at your school already has an account (${other}). Each learner may have only one ZEC account. If that is you, sign in with that ZEC ID; if not, ask ZIVA for help.` };
  await db().from("zec_learners").update({ full_name: name }).eq("id", me.id);
  await logActivity(me.id, "learner", "name saved");
  revalidatePath("/zec/home");
  if (f.get("next") === "home") redirect("/zec/home");
  return { ok: "Your name is saved." };
}
