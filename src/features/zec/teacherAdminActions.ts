"use server";

import { publishExam } from "@/features/zec/examActions";
import { applyFixes } from "@/server/zec/fixes";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/server/auth";
import { db, hashSecret, logActivity, randomCode } from "@/server/zec/core";
import { endAllTeacherSessions, mailTeacher, notifyTeacher, submissionEvent } from "@/server/zec/teacher";
import { ROLE_LABEL } from "@/features/zec/teacherPolicy";
import { criticalLabel } from "@/features/zec/rubric";
import { importQuestions, type DraftQuestion } from "@/features/zec/bankActions";
import { findSlot, officialMinutes, recommendedMinutes, showTime, zecSettings, type Rates } from "@/server/zec/schedule";

const UUID = /^[0-9a-f-]{36}$/;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export type AState = { error?: string; ok?: string } | undefined;

// ---------- teachers

export async function decideTeacher(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  const decision = text(f, "decision");
  if (!UUID.test(id) || !["approved", "rejected"].includes(decision)) return;
  const { data } = await db()
    .from("zec_teachers")
    .update({ status: decision, admin_note: text(f, "note").slice(0, 500), decided_at: new Date().toISOString() })
    .eq("id", id)
    .in("status", ["pending", "info_requested"])
    .select("full_name, application_no, wanted_subjects")
    .maybeSingle();
  if (data) {
    await logActivity(null, "admin", `teacher ${decision}`, { teacher: data.full_name });
    if (decision === "approved") {
      const { data: no } = await db().rpc("zec_teacher_number", { p_teacher: id });
      // In-portal notice (also emailed) plus a full appointment email.
      await db()
        .from("zec_teacher_notifications")
        .insert({ teacher_id: id, title: "Welcome to ZEC", body: `Your teacher contributor account is active. Your teacher ID is ${no ?? "shown in My account"}.`, link: "/zec/teacher/home" });
      await sendWelcome(id);
    } else {
      // Respectful, and never includes the Director's internal note.
      await mailTeacher(
        id,
        `ZEC: your application (${data.application_no})`,
        `Thank you for your interest in contributing to ZIVA EXAMINATION CONSULT (ZEC) and for the time you took to apply.\n\n` +
          `After careful review, we are not able to approve your application at this time. This is not a judgement of your work as a teacher. ` +
          `You are welcome to contact ZEC on WhatsApp if you have any questions.`,
        "application_rejected",
      );
    }
  }
  revalidatePath("/admin/zec/teachers");
}

/** Asks the applicant for more information. The question is emailed; the applicant answers at /zec/teacher/apply/more. */
export async function askTeacherForInfo(_: AState, f: FormData): Promise<AState> {
  await requireAdmin();
  const id = text(f, "id");
  const question = text(f, "question").slice(0, 1000);
  if (!UUID.test(id)) return { error: "Unknown applicant." };
  if (question.length < 5) return { error: "Write what you need the applicant to tell you." };
  const { data } = await db()
    .from("zec_teachers")
    .update({ status: "info_requested", info_request: question, info_requested_at: new Date().toISOString(), info_response: "", info_answered_at: null })
    .eq("id", id)
    .in("status", ["pending", "info_requested"])
    .select("full_name, application_no")
    .maybeSingle();
  if (!data) return { error: "This application is no longer waiting for a decision." };
  await logActivity(null, "admin", "teacher asked for more information", { teacher: data.full_name });
  const sent = await mailTeacher(
    id,
    `ZEC: more information needed (${data.application_no})`,
    `Thank you for applying to ZIVA EXAMINATION CONSULT (ZEC). Before deciding, the Director needs more information:\n\n${question}\n\n` +
      `Please answer here: https://zivarukah.com/zec/teacher/apply/more (sign in with your Gmail address and the password you chose).`,
    "info_requested",
  );
  revalidatePath("/admin/zec/teachers");
  return sent ? { ok: "Request sent by email." } : { error: "Saved, but the email was NOT sent (see the email log below). Contact the applicant another way." };
}

/** Activate or deactivate. A deactivated teacher is signed out and can no longer submit. */
export async function setTeacherActive(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  const active = text(f, "active") === "1";
  if (!UUID.test(id)) return;
  await db()
    .from("zec_teachers")
    .update({ status: active ? "approved" : "deactivated" })
    .eq("id", id)
    .in("status", ["approved", "deactivated"]);
  if (!active) await endAllTeacherSessions(id);
  await notifyTeacher(id, active ? "Your account is active again" : "Your account was deactivated", active ? "You can submit examinations again." : "You can no longer submit examinations. Contact the administrator on WhatsApp.");
  await logActivity(null, "admin", active ? "teacher activated" : "teacher deactivated", { teacher: id });
  revalidatePath("/admin/zec/teachers");
}

export async function setTeacherSubjects(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  const wanted = f.getAll("subject").map(String).filter((x) => UUID.test(x));
  const s = db();
  const { data: before } = await s.from("zec_teacher_subjects").select("subject_id").eq("teacher_id", id);
  const had = new Set((before ?? []).map((r) => r.subject_id));
  const gone = [...had].filter((x) => !wanted.includes(x));
  const added = wanted.filter((x) => !had.has(x));
  if (gone.length) await s.from("zec_teacher_subjects").delete().eq("teacher_id", id).in("subject_id", gone);
  if (added.length) await s.from("zec_teacher_subjects").insert(added.map((subject_id) => ({ teacher_id: id, subject_id })));
  if (gone.length || added.length) {
    await notifyTeacher(id, "Your subjects were updated", "Open My subjects to see the subjects you can submit for.", "/zec/teacher/submissions#subjects");
    await logActivity(null, "admin", "teacher subjects changed", { teacher: id, added: added.length, removed: gone.length });
  }
  revalidatePath("/admin/zec/teachers");
}

/** Makes a temporary password the admin passes to the teacher (shown once). */
export async function resetTeacherPassword(_: AState, f: FormData): Promise<AState> {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return { error: "Unknown teacher." };
  const temp = `${randomCode(4)}-${randomCode(4)}`;
  await db().from("zec_teachers").update({ password_hash: await hashSecret(temp) }).eq("id", id);
  await endAllTeacherSessions(id);
  await logActivity(null, "admin", "teacher password reset", { teacher: id });
  return { ok: `Temporary password: ${temp} — give it to the teacher privately and ask them to change it in My account. It will not be shown again.` };
}

// ---------- settings

export async function saveScheduleSettings(f: FormData) {
  await requireAdmin();
  const rates: Partial<Rates> = {};
  for (const k of ["mcq", "tf", "gap", "short", "essay", "practical"] as const) {
    const v = Number(text(f, `rate_${k}`));
    if (Number.isFinite(v) && v >= 0 && v <= 30) rates[k] = Math.round(v * 10) / 10;
  }
  const sw = Number(text(f, "start_window"));
  const now = new Date().toISOString();
  await db()
    .from("zec_settings")
    .upsert([
      { key: "minutes_per_mark", value: rates, updated_at: now },
      { key: "start_window_min", value: Number.isInteger(sw) && sw >= 5 && sw <= 720 ? sw : 30, updated_at: now },
    ]);
  revalidatePath("/admin/zec/settings");
}

/**
 * Deletes a subject the administrator added. Built-in GES subjects cannot be
 * deleted. A subject already used by questions, examinations or submissions
 * is archived instead, so no records are lost.
 */
export async function deleteSubject(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  const s = db();
  const { data: sub } = await s.from("zec_subjects").select("id, name, is_core").eq("id", id).maybeSingle();
  if (!sub || sub.is_core) return;
  const { error } = await s.from("zec_subjects").delete().eq("id", id).eq("is_core", false);
  if (error) {
    await s.from("zec_subjects").update({ status: "archived" }).eq("id", id);
    await logActivity(null, "admin", "subject archived (in use, not deleted)", { subject: sub.name });
  } else {
    await logActivity(null, "admin", "subject deleted", { subject: sub.name });
  }
  revalidatePath("/admin/zec/settings");
}

export async function setMathsScience(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  await db().from("zec_subjects").update({ maths_science: text(f, "on") === "1" }).eq("id", id);
  revalidatePath("/admin/zec/settings");
}

// ---------- reviewing submissions

const REVIEWABLE = ["pending_review", "resubmitted"];

export async function returnSubmission(_: AState, f: FormData): Promise<AState> {
  await requireAdmin();
  const id = text(f, "id");
  const decision = text(f, "decision");
  const comment = text(f, "comment").slice(0, 2000);
  if (!UUID.test(id) || !["returned", "rejected"].includes(decision)) return { error: "Unknown action." };
  if (comment.length < 3) return { error: decision === "returned" ? "Write what the teacher must correct." : "Write the reason for rejecting." };
  const { data } = await db()
    .from("zec_submissions")
    .update({ status: decision, admin_comment: comment, updated_at: new Date().toISOString() })
    .eq("id", id)
    .in("status", REVIEWABLE)
    .select("teacher_id, title")
    .maybeSingle();
  if (!data) return { error: "This submission is not waiting for review." };
  await submissionEvent(id, "admin", decision === "returned" ? "returned for correction" : "rejected", comment);
  await notifyTeacher(
    data.teacher_id,
    decision === "returned" ? `Correction needed: ${data.title}` : `Not approved: ${data.title}`,
    comment,
    `/zec/teacher/submissions/${id}`,
  );
  revalidatePath(`/admin/zec/submissions/${id}`);
  return { ok: decision === "returned" ? "Returned to the teacher for correction." : "Rejected. The teacher has been told." };
}

/**
 * Approves a submission: checks the length from the extracted questions,
 * runs the timetable checker again with that length, creates a draft
 * examination with those questions, and tells the teacher. The admin then
 * publishes it from the examination page (with the usual checks and backup).
 */
export async function approveSubmission(_: AState, f: FormData): Promise<AState> {
  await requireAdmin();
  const r = await approveCore(text(f, "id"), text(f, "category"), text(f, "comment"));
  if (r.error) return { error: r.error };
  const pub = await publishNow(r.examId!);
  redirect(`/admin/zec/exams/${r.examId}?from=submission${pub ? `&problem=${encodeURIComponent(pub)}` : "&published=1"}`);
}

/**
 * The simple review: the admin's phone has read the teacher's file; this saves
 * those questions (answers kept as the marking scheme, never shown while writing)
 * and approves in one step. Returns the new examination to publish.
 */
export async function approveSimple(input: { id: string; items: DraftQuestion[]; comment?: string }): Promise<{ error?: string; examId?: string }> {
  await requireAdmin();
  if (!UUID.test(input.id)) return { error: "Unknown submission." };
  const s = db();
  const { data: sub } = await s.from("zec_submissions").select("class_id, subject_id, question_paper_id, status").eq("id", input.id).maybeSingle();
  if (!sub || !REVIEWABLE.includes(sub.status)) return { error: "This submission is not waiting for review." };
  const { count } = await s.from("zec_questions").select("id", { count: "exact", head: true }).eq("submission_id", input.id).eq("is_archived", false);
  if (!count) {
    const r = await importQuestions({ classId: sub.class_id, subjectId: sub.subject_id, paperId: sub.question_paper_id, strand: "", topic: "", items: input.items, submissionId: input.id });
    if (r.error) return { error: r.error };
  }
  const { data: cat } = await s.from("zec_categories").select("id").eq("is_active", true).order("sort").limit(1).maybeSingle();
  if (!cat) return { error: "Add an examination category first (More → Subjects, grades & timing)." };
  const r = await approveCore(input.id, cat.id, input.comment ?? "");
  // Published straight away; if it cannot be (e.g. a clash), it stays a draft and the exam page says why.
  if (r.examId) await publishNow(r.examId);
  return r;
}

/**
 * ZEC-EQAS rules before approval: no unresolved critical defect; when reviewers have reported, the
 * Director records agree/disagree with reasons, consistently; near-identical questions are checked by a person.
 */
async function qualityGate(id: string, round: number, view: string | null, viewRound: number | null): Promise<string | null> {
  const s = db();
  const { data: revs } = await s.from("zec_reviews").select("kind, total, critical, recommendation").eq("submission_id", id).eq("round", round);
  const all = revs ?? [];
  const crit = [...new Set(all.flatMap((r) => (r.critical as string[]) ?? []))];
  if (crit.length) return `A critical defect is recorded (${crit.map(criticalLabel).join(", ")}). Return the paper for correction; it cannot be approved until a corrected version is reviewed without critical defects.`;
  const reviewers = all.filter((r) => r.kind !== "director");
  if (reviewers.length) {
    if (!view || viewRound !== round) return "Reviewers have evaluated this paper. Record whether you agree or disagree with their recommendation, with your reasons (Quality review box), before deciding.";
    const senior = reviewers.find((r) => r.kind === "senior");
    const votes = reviewers.filter((r) => r.kind === "review");
    const rec = senior?.recommendation ?? (votes.filter((r) => r.recommendation === "approve").length * 2 > votes.length ? "approve" : "not approve");
    if (view === "agree" && rec !== "approve")
      return "You agreed with the reviewers, who did not recommend approval. Return it for correction, or record that you disagree (with reasons) before approving.";
  }
  const { data: qs } = await s.from("zec_questions").select("id").eq("submission_id", id).eq("is_archived", false);
  const qids = (qs ?? []).map((q) => q.id);
  if (qids.length) {
    const { count } = await s.from("zec_question_matches").select("id", { count: "exact", head: true }).in("question_id", qids).eq("status", "open").gte("score", 0.85);
    if (count) return `${count} question(s) look almost identical to questions already in the bank. Check them in "Possible repeated questions" and decide each one before approving.`;
  }
  return null;
}

async function approveCore(id: string, categoryId: string, comment: string): Promise<{ error?: string; examId?: string }> {
  if (!UUID.test(id) || !UUID.test(categoryId)) return { error: "Choose the examination category." };
  const s = db();
  const { data: sub } = await s
    .from("zec_submissions")
    .select("id, ref_no, teacher_id, subject_id, class_id, title, instructions, preferred_start, preferred_duration, catchup_days, proposed_start, question_paper_id, scheme_paper_id, scheme_in_paper, status, ai_checked_at, round, director_view, director_view_round")
    .eq("id", id)
    .maybeSingle();
  if (!sub || !REVIEWABLE.includes(sub.status)) return { error: "This submission is not waiting for review." };
  // The owner's rule: every paper is checked with ChatGPT, and the feedback saved, before it is accepted.
  if (!sub.ai_checked_at) return { error: "Check this paper with ChatGPT first and save the feedback (purple box at the top)." };
  if (!sub.question_paper_id || (!sub.scheme_paper_id && !sub.scheme_in_paper))
    return { error: "Both the question paper and the marking scheme are needed before approval." };
  const gate = await qualityGate(id, sub.round, sub.director_view, sub.director_view_round);
  if (gate) return { error: gate };
  const { data: year } = await s.from("zec_academic_years").select("id").eq("is_active", true).maybeSingle();
  if (!year) return { error: "Activate an academic year first (Overview & codes)." };

  const { data: qs } = await s
    .from("zec_questions")
    .select("id, parent_id, sort, label, qtype, prompt, options, answer, marks, is_drawing, image_path, marking_points, model_answer, explanation, is_archived")
    .eq("submission_id", id)
    .eq("is_archived", false)
    .order("sort");
  const questions = qs ?? [];
  if (!questions.some((q) => q.qtype !== "heading")) return { error: "Import the questions from the teacher's paper into the bank first (button above), and check them." };
  const auto = questions.filter((q) => ["mcq", "tf"].includes(q.qtype) && !q.answer);
  if (auto.length) return { error: `Add the correct answer for ${auto.length} choice question(s) (apply the marking scheme or edit them in the bank): ${auto.slice(0, 8).map((q) => q.label || "?").join(", ")}.` };

  const { rates, startWindow } = await zecSettings();
  const rec = recommendedMinutes(questions as { qtype: string; marks: number; is_drawing: boolean }[], rates);
  const len = officialMinutes(sub.preferred_duration, rec);
  const wanted = new Date(sub.proposed_start ?? sub.preferred_start ?? Date.now());
  const slot = await findSlot(sub.class_id, wanted, len.minutes);
  const opens = slot.start;
  const closes = new Date(opens.getTime() + startWindow * 60_000);

  const { data: exam, error } = await s
    .from("zec_exams")
    .insert({
      title: sub.title,
      class_id: sub.class_id,
      subject_id: sub.subject_id,
      category_id: categoryId,
      academic_year_id: year.id,
      instructions: sub.instructions,
      opens_at: opens.toISOString(),
      closes_at: closes.toISOString(),
      duration_min: len.minutes,
      catchup_days: Math.min(7, Math.max(0, Number(sub.catchup_days ?? 0))),
      submission_id: id,
      // The teacher's original PDFs are NOT attached: they may show the school's name.
      // Attach cleaned copies on the examination page if learners should download them after results.
    })
    .select("id")
    .single();
  if (error || !exam) return { error: `Could not create the examination: ${error?.message}` };

  // Copy the questions, each part after the question it belongs to.
  const idMap = new Map<string, string>();
  const sortOf = new Map(questions.map((q, i) => [q.id, i]));
  const known = new Set(questions.map((q) => q.id));
  let left = [...questions];
  while (left.length) {
    const ready = left.filter((q) => !q.parent_id || !known.has(q.parent_id) || idMap.has(q.parent_id));
    if (!ready.length) break;
    for (const q of ready) {
      const { data: eq, error: e2 } = await s
        .from("zec_exam_questions")
        .insert({
          exam_id: exam.id,
          source_question_id: q.id,
          parent_eq_id: q.parent_id ? (idMap.get(q.parent_id) ?? null) : null,
          sort: sortOf.get(q.id) ?? 0,
          label: q.label,
          qtype: q.qtype,
          prompt: q.prompt,
          options: q.options,
          answer: q.answer,
          marks: q.qtype === "heading" ? 0 : q.marks,
          is_drawing: q.is_drawing,
          image_path: q.image_path,
          marking_points: q.marking_points,
          model_answer: q.model_answer,
          explanation: q.explanation,
        })
        .select("id")
        .single();
      if (e2 || !eq) return { error: `Examination created, but a question could not be copied: ${e2?.message}. Open Examinations to fix it.` };
      idMap.set(q.id, eq.id);
    }
    left = left.filter((q) => !idMap.has(q.id));
  }

  const timeChanged = opens.getTime() !== new Date(sub.preferred_start ?? 0).getTime();
  const timeNote = timeChanged
    ? `${slot.reason || "The timetable checker set a different time from the one you asked for."} Official time: ${showTime(opens)}.`
    : `Confirmed time: ${showTime(opens)}.`;
  await s
    .from("zec_submissions")
    .update({
      status: "scheduled",
      exam_id: exam.id,
      official_duration: len.minutes,
      duration_note: len.note,
      proposed_start: opens.toISOString(),
      admin_comment: comment.slice(0, 2000),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  await s.from("zec_questions").update({ exam_year: opens.getUTCFullYear() }).eq("submission_id", id).is("exam_year", null);
  await submissionEvent(id, "admin", "approved", comment, { exam: exam.id, opens: opens.toISOString(), minutes: len.minutes });
  // The paper's questions are now approved ZEC questions (kept out of practice until the examination's results are released).
  await s.from("zec_questions").update({ review_status: "approved", collection: "official" }).eq("submission_id", id).eq("review_status", "draft");
  await notifyTeacher(
    sub.teacher_id,
    `Approved: ${sub.title}`,
    [timeNote, `Length: ${len.minutes} minutes.`, len.note].filter(Boolean).join(" "),
    `/zec/teacher/submissions/${id}`,
  );
  await logActivity(null, "admin", "teacher submission approved", { ref: sub.ref_no });
  return { examId: exam.id };
}

/** Places pictures and answers the teacher sent by question number (also done automatically on import). */
export async function placeTeacherFixes(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id)) return;
  await applyFixes(id);
  revalidatePath(`/admin/zec/submissions/${id}`);
}

/** Approval also publishes (owner, 12 Dec 2026): the examination appears for learners at its time without a second step.
 *  Returns a reason if it could not be published (it then stays a draft to publish by hand). */
async function publishNow(examId: string): Promise<string | null> {
  const fd = new FormData();
  fd.set("id", examId);
  const r = await publishExam(undefined, fd);
  return r?.error ?? null;
}

/** The welcome email for an approved teacher (sent on approval, and again from the Teachers page). */
async function sendWelcome(id: string): Promise<boolean> {
  const { data } = await db().from("zec_teachers").select("application_no, teacher_no, wanted_subjects, roles").eq("id", id).maybeSingle();
  if (!data) return false;
  const roles = ((data.roles as string[] | null) ?? ["subject_teacher"]).map((r) => ROLE_LABEL[r] ?? r).join(", ");
  return mailTeacher(
    id,
    `ZEC: Welcome, your application is approved (${data.application_no})`,
    `Congratulations! We are pleased to inform you that your application to contribute to ZIVA EXAMINATION CONSULT (ZEC) has been approved. Your teacher contributor account is now active.\n\n` +
      `Application number: ${data.application_no}\nTeacher ID: ${data.teacher_no ?? "shown in My account"}\nApproved subject: ${data.wanted_subjects}\nRole: ${roles}\n\n` +
      `How to get started:\n` +
      `1. Sign in at https://zivarukah.com/login with your Gmail address (or your Teacher ID) and the password you chose.\n` +
      `2. Open "My subjects" to see the subjects and classes you can contribute to.\n` +
      `3. Submit your first examination: upload the question paper with a complete marking scheme, or post single questions to the ZEC question bank. A paper without a marking scheme cannot be accepted.\n` +
      `4. Follow each paper under "My submissions": you will be told when it is reviewed, approved or returned for correction.\n\n` +
      `Every paper is checked against the ZEC quality standards before learners see it, and your name and school are never shown to learners.\n\n` +
      `Thank you for joining us in helping JHS learners prepare for the BECE with confidence. We look forward to working with you.`,
    "application_approved",
  );
}

/** Sends the welcome email again (Teachers page button). */
export async function resendWelcome(_: AState, f: FormData): Promise<AState> {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return { error: "Unknown teacher." };
  return (await sendWelcome(id)) ? { ok: "Welcome email sent." } : { error: "Not sent. See the email log for the reason." };
}
