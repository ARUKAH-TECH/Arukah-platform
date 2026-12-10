import "server-only";
import { randomBytes, createHash } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/server/zec/core";
import { sendMailResult } from "@/server/mail";

// ZEC teacher contributors: their own sign-in (email address + password),
// separate from learners and from the website admin. Session tokens are kept
// only as SHA-256 hashes. Every check is made here on the server.

const COOKIE = "zec_teacher";
const HOURS = 12;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** " Kofi.Mensah@Gmail.com " → "kofi.mensah@gmail.com", or null. */
export function normaliseEmail(input: string): string | null {
  const e = input.trim().toLowerCase();
  return e.length <= 120 && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e) ? e : null;
}

/** Teachers choose their own password: at least 4 characters. */
export const teacherPasswordProblem = (pw: string) =>
  pw.length < 4 ? "Use at least 4 characters for the password." : pw.length > 100 ? "That password is too long." : null;

export async function startTeacherSession(teacherId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + HOURS * 3600_000);
  const { error } = await db().from("zec_teacher_sessions").insert({ token_hash: sha256(token), teacher_id: teacherId, expires_at: expires.toISOString() });
  if (error) throw new Error("Could not start the session.");
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", expires });
}

export async function endTeacherSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db().from("zec_teacher_sessions").delete().eq("token_hash", sha256(token));
  jar.delete(COOKIE);
}

export async function endAllTeacherSessions(teacherId: string) {
  await db().from("zec_teacher_sessions").delete().eq("teacher_id", teacherId);
}

export type ZecTeacher = { id: string; teacher_no: string | null; full_name: string; school: string; email: string; status: "approved" | "deactivated"; roles: string[] };

/** The signed-in teacher, or null. Deactivated teachers can still sign in to see their history, but cannot submit. */
export const currentTeacher = cache(async (): Promise<ZecTeacher | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const { data } = await db()
    .from("zec_teacher_sessions")
    .select("expires_at, zec_teachers(id, teacher_no, full_name, school, email, status, roles)")
    .eq("token_hash", sha256(token))
    .maybeSingle();
  const row = data as unknown as { expires_at: string; zec_teachers: { id: string; teacher_no: string | null; full_name: string; school: string; email: string; status: string; roles: string[] | null } | null } | null;
  if (!row?.zec_teachers || Date.parse(row.expires_at) < Date.now()) return null;
  const t = row.zec_teachers;
  if (t.status !== "approved" && t.status !== "deactivated") return null;
  return { ...t, status: t.status, roles: t.roles ?? ["subject_teacher"] };
});

export async function requireTeacher(): Promise<ZecTeacher> {
  const t = await currentTeacher();
  if (!t) redirect("/zec/teacher?signin=1");
  return t;
}

/**
 * Subjects this teacher may submit for: the active subjects the admin assigned,
 * plus every active Mathematics/Science subject when any assigned subject is one.
 */
export async function allowedSubjects(teacherId: string): Promise<{ id: string; name: string; assigned: boolean }[]> {
  const s = db();
  const [{ data: mine }, { data: active }] = await Promise.all([
    s.from("zec_teacher_subjects").select("subject_id").eq("teacher_id", teacherId),
    s.from("zec_subjects").select("id, name, maths_science").eq("status", "active").order("name"),
  ]);
  const assigned = new Set((mine ?? []).map((r) => r.subject_id));
  const list = active ?? [];
  const ms = list.some((x) => assigned.has(x.id) && x.maths_science);
  return list.filter((x) => assigned.has(x.id) || (ms && x.maths_science)).map((x) => ({ id: x.id, name: x.name, assigned: assigned.has(x.id) }));
}

/**
 * Emails a teacher (or applicant) and records the result in the email log.
 * Returns true only when Gmail accepted the email.
 */
export async function mailTeacher(teacherId: string, subject: string, body: string, kind = ""): Promise<boolean> {
  const { data: t } = await db().from("zec_teachers").select("email, full_name").eq("id", teacherId).maybeSingle();
  if (!t?.email) return false;
  const r = await sendMailResult(t.email, subject, `Dear ${t.full_name},\n\n${body}`);
  const { error } = await db()
    .from("zec_email_log")
    .insert({ teacher_id: teacherId, to_email: t.email, subject: subject.slice(0, 200), kind: kind.slice(0, 40), ok: r.ok, error: r.why });
  if (error) console.error("[zec] email log failed", error.message);
  return r.ok;
}

export async function notifyTeacher(teacherId: string | null, title: string, body = "", link = "") {
  if (!teacherId) return;
  const { error } = await db().from("zec_teacher_notifications").insert({ teacher_id: teacherId, title: title.slice(0, 120), body: body.slice(0, 800), link });
  if (error) console.error("[zec] teacher notify failed", error.message);
  // The same message also goes to the teacher's Gmail (logged, including failures).
  const open = `https://zivarukah.com${link || "/zec/teacher/home"}`;
  await mailTeacher(teacherId, `ZEC: ${title}`, `${body || title}\n\nOpen your ZEC teacher portal: ${open}`, "notification");
}

export async function submissionEvent(submissionId: string, actor: "teacher" | "admin" | "system", action: string, comment = "", detail: Record<string, unknown> = {}) {
  const { error } = await db().from("zec_submission_events").insert({ submission_id: submissionId, actor, action, comment: comment.slice(0, 2000), detail });
  if (error) console.error("[zec] submission event failed", error.message);
}

export const isReviewer = (t: ZecTeacher) => t.roles.includes("subject_reviewer") || t.roles.includes("senior_reviewer");
export const isSenior = (t: ZecTeacher) => t.roles.includes("senior_reviewer");

/** An active reviewer who covers this submission's subject (and did not write it), or null. */
export async function reviewerFor(submissionId: string): Promise<{ me: ZecTeacher; sub: { id: string; teacher_id: string | null; subject_id: string; round: number; status: string } } | null> {
  const me = await requireTeacher();
  if (me.status !== "approved" || !isReviewer(me)) return null;
  const { data: sub } = await db().from("zec_submissions").select("id, teacher_id, subject_id, round, status").eq("id", submissionId).maybeSingle();
  if (!sub || sub.teacher_id === me.id) return null;
  const subjects = await allowedSubjects(me.id);
  if (!subjects.some((x) => x.id === sub.subject_id)) return null;
  return { me, sub };
}
