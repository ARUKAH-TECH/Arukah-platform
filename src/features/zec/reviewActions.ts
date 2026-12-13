"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db, logActivity } from "@/server/zec/core";
import { isSenior, mailTeacher, reviewerFor, submissionEvent } from "@/server/zec/teacher";
import { RECOMMEND, readRubric } from "@/features/zec/rubric";
import { ROLE_LABEL } from "@/features/zec/teacherPolicy";

export type RState = { error?: string; ok?: string } | undefined;

const UUID = /^[0-9a-f-]{36}$/;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const REVIEWABLE = ["pending_review", "resubmitted"];

async function alertAdmin(message: string) {
  await db().from("zec_admin_alerts").insert({ message: message.slice(0, 500) });
}

/** Saves (or replaces) one reviewer's rubric review for the current round. */
async function storeReview(input: {
  submissionId: string;
  round: number;
  reviewerId: string | null;
  kind: "review" | "senior" | "director";
  f: FormData;
}): Promise<RState> {
  const r = readRubric(input.f);
  if ("error" in r) return { error: r.error };
  const recommendation = text(input.f, "recommendation");
  if (!(recommendation in RECOMMEND)) return { error: "Choose your recommendation." };
  const observations = text(input.f, "observations").slice(0, 4000);
  if (recommendation !== "approve" && observations.length < 5) return { error: "Write your observations: what must be corrected, or why it should be rejected." };
  if (recommendation === "approve" && r.critical.length) return { error: "You cannot recommend approval while a critical defect is ticked." };
  const s = db();
  const row = {
    submission_id: input.submissionId,
    round: input.round,
    reviewer_id: input.reviewerId,
    kind: input.kind,
    scores: r.scores,
    total: r.total,
    critical: r.critical,
    observations,
    recommendation,
    updated_at: new Date().toISOString(),
  };
  let q = s.from("zec_reviews").select("id").eq("submission_id", input.submissionId).eq("round", input.round).eq("kind", input.kind);
  q = input.reviewerId ? q.eq("reviewer_id", input.reviewerId) : q.is("reviewer_id", null);
  const { data: had } = await q.maybeSingle();
  const { error } = had ? await s.from("zec_reviews").update(row).eq("id", had.id) : await s.from("zec_reviews").insert(row);
  if (error) return { error: `Could not save: ${error.message}` };
  return { ok: `${had ? "Updated" : "Saved"}: ${r.total}/100, recommendation "${RECOMMEND[recommendation]}".` };
}

/** A Subject Reviewer (or Senior Subject Reviewer) scores a submission in their subject. */
export async function saveReview(_: RState, f: FormData): Promise<RState> {
  const id = text(f, "id");
  if (!UUID.test(id)) return { error: "Unknown submission." };
  const ctx = await reviewerFor(id);
  if (!ctx) return { error: "You are not a reviewer for this submission." };
  if (!REVIEWABLE.includes(ctx.sub.status)) return { error: "This submission is not waiting for review." };
  const kind = text(f, "kind") === "senior" && isSenior(ctx.me) ? "senior" : "review";
  const r = await storeReview({ submissionId: id, round: ctx.sub.round, reviewerId: ctx.me.id, kind, f });
  if (r?.ok) {
    await submissionEvent(id, "teacher", kind === "senior" ? "senior reviewer's consolidated recommendation saved" : "reviewer's evaluation saved", "", {
      reviewer: ctx.me.teacher_no,
      round: ctx.sub.round,
    });
    await alertAdmin(`${kind === "senior" ? "Senior reviewer" : "Reviewer"} ${ctx.me.full_name} ${r.ok}`);
    revalidatePath(`/zec/teacher/reviews/${id}`);
    revalidatePath(`/admin/zec/submissions/${id}`);
  }
  return r;
}

/** A short-lived link to a submission's paper, for a reviewer of that subject. */
export async function reviewerFileLink(submissionId: string, which: "questions" | "scheme"): Promise<string | null> {
  if (!UUID.test(submissionId)) return null;
  const ctx = await reviewerFor(submissionId);
  if (!ctx) return null;
  const { data } = await db()
    .from("zec_submissions")
    .select("qp:zec_papers!zec_submissions_question_paper_id_fkey(storage_path), sp:zec_papers!zec_submissions_scheme_paper_id_fkey(storage_path)")
    .eq("id", submissionId)
    .maybeSingle();
  const p = ((which === "questions" ? data?.qp : data?.sp) as unknown as { storage_path: string } | null)?.storage_path;
  if (!p) return null;
  return (await db().storage.from("zec-files").createSignedUrl(p, 600)).data?.signedUrl ?? null;
}

// ---------- the Director

/** The Director's own rubric evaluation (optional; useful when no reviewer covers the subject yet). */
export async function saveDirectorReview(_: RState, f: FormData): Promise<RState> {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return { error: "Unknown submission." };
  const { data: sub } = await db().from("zec_submissions").select("round, status").eq("id", id).maybeSingle();
  if (!sub || !REVIEWABLE.includes(sub.status)) return { error: "This submission is not waiting for review." };
  const r = await storeReview({ submissionId: id, round: sub.round, reviewerId: null, kind: "director", f });
  if (r?.ok) {
    await submissionEvent(id, "admin", "Director's rubric evaluation saved");
    revalidatePath(`/admin/zec/submissions/${id}`);
  }
  return r;
}

/** The Director agrees or disagrees with the reviewers' recommendation, with reasons. */
export async function setDirectorView(_: RState, f: FormData): Promise<RState> {
  const admin = await requireAdmin();
  const id = text(f, "id");
  const view = text(f, "view");
  const reason = text(f, "reason").slice(0, 2000);
  if (!UUID.test(id) || !["agree", "disagree"].includes(view)) return { error: "Choose agree or disagree." };
  if (reason.length < 5) return { error: "Write your reasons." };
  const { data: sub } = await db().from("zec_submissions").select("round, status").eq("id", id).maybeSingle();
  if (!sub || !REVIEWABLE.includes(sub.status)) return { error: "This submission is not waiting for review." };
  await db()
    .from("zec_submissions")
    .update({ director_view: view, director_reason: reason, director_view_round: sub.round, director_view_at: new Date().toISOString() })
    .eq("id", id);
  await submissionEvent(id, "admin", view === "agree" ? "Director agrees with the reviewers" : "Director disagrees with the reviewers", reason, { by: admin.email });
  revalidatePath(`/admin/zec/submissions/${id}`);
  return { ok: "Your view is recorded." };
}

/** Decides a flagged pair of similar questions. Never deletes anything. */
export async function decideMatch(f: FormData) {
  const admin = await requireAdmin();
  const id = text(f, "id");
  const status = text(f, "status");
  if (!UUID.test(id) || !["exact", "similar", "concept", "not_related", "open"].includes(status)) return;
  await db()
    .from("zec_question_matches")
    .update({ status, note: text(f, "note").slice(0, 500), decided_by: admin.email ?? "admin", decided_at: status === "open" ? null : new Date().toISOString() })
    .eq("id", id);
  await logActivity(null, "admin", "question match decided", { match: id, status });
  const back = text(f, "back");
  if (back.startsWith("/admin/zec/")) revalidatePath(back);
}

/** The Director appoints roles. A teacher holds more than one role only when ticked here. */
export async function setTeacherRoles(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  const roles = [...new Set(f.getAll("role").map(String).filter((r) => r in ROLE_LABEL))];
  if (!roles.length) roles.push("subject_teacher");
  const { data: before } = await db().from("zec_teachers").select("roles").eq("id", id).maybeSingle();
  const had = new Set((before?.roles as string[] | null) ?? []);
  const added = roles.filter((r) => !had.has(r));
  await db().from("zec_teachers").update({ roles }).eq("id", id);
  await logActivity(null, "admin", "teacher roles changed", { teacher: id, roles });
  if (added.length) {
    await db()
      .from("zec_teacher_notifications")
      .insert({ teacher_id: id, title: "New role", body: `You have been appointed: ${added.map((r) => ROLE_LABEL[r]).join(", ")}.`, link: "/zec/teacher/home" });
    await sendAppointment(id, added, roles);
  }
  revalidatePath("/admin/zec/teachers");
}

/** The appointment email: the new role(s), all roles, and what the role means. */
async function sendAppointment(id: string, added: string[], roles: string[]): Promise<boolean> {
  return mailTeacher(
    id,
    `ZEC: New appointment: ${added.map((r) => ROLE_LABEL[r]).join(", ")}`,
    `Congratulations! In recognition of your contribution to ZIVA EXAMINATION CONSULT (ZEC), the Director has appointed you to a new role.\n\n` +
      `New role: ${added.map((r) => ROLE_LABEL[r]).join(", ")}\nAll your roles: ${roles.map((r) => ROLE_LABEL[r]).join(", ")}\nEffective: ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Accra" })}\n\n` +
      (added.includes("senior_reviewer")
        ? `As a Senior Subject Reviewer, you review papers in your subjects with the ZEC 100-mark rubric, guide the other reviewers, and give the leading recommendation on each paper: approve, correct or reject. The Director makes the final decision.\n\n`
        : added.includes("subject_reviewer")
          ? `As a Subject Reviewer, you check papers submitted in your subjects with the ZEC 100-mark rubric and recommend whether each should be approved, corrected or rejected. The Director makes the final decision.\n\n`
          : "") +
      (added.some((r) => r !== "subject_teacher") ? `Papers waiting for you are under "Review submissions" in your teacher menu. Please review fairly, confidentially and on time.\n\n` : "") +
      `Sign in: https://zivarukah.com/login\n\nThank you for your commitment to quality examinations for ZEC learners.`,
    "appointment",
  );
}

/** Sends the appointment email again for the reviewer roles the teacher holds now (Teachers page button). */
export async function resendAppointment(_: { ok?: string; error?: string } | undefined, f: FormData): Promise<{ ok?: string; error?: string } | undefined> {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return { error: "Unknown teacher." };
  const { data } = await db().from("zec_teachers").select("roles").eq("id", id).maybeSingle();
  const roles = ((data?.roles as string[] | null) ?? []).filter((r) => r in ROLE_LABEL);
  const special = roles.filter((r) => r !== "subject_teacher");
  if (!special.length) return { error: "This teacher has no reviewer role to announce." };
  return (await sendAppointment(id, special, roles)) ? { ok: "Role email sent." } : { error: "Not sent. See the email log for the reason." };
}
