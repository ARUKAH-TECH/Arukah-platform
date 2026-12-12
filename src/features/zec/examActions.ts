"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/server/auth";
import { db, logActivity, notifyClass } from "@/server/zec/core";
import { backupZec } from "@/server/zec/backup";
import { clashFor } from "@/server/zec/schedule";
import { notifyTeacher, submissionEvent } from "@/server/zec/teacher";

const UUID = /^[0-9a-f-]{36}$/;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
// Ghana keeps UTC all year, so a typed date and time is read as UTC.
const ghanaTime = (v: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? new Date(`${v}:00Z`) : null);
const show = (d: Date | string) =>
  new Date(d).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour12: true, hour: "numeric", minute: "2-digit", timeZone: "Africa/Accra" });

function examFields(f: FormData) {
  const opens = ghanaTime(text(f, "opens"));
  const closes = ghanaTime(text(f, "closes"));
  const duration = Number(text(f, "duration"));
  const row = {
    title: text(f, "title").slice(0, 160),
    class_id: text(f, "class"),
    subject_id: text(f, "subject"),
    category_id: text(f, "category"),
    instructions: text(f, "instructions").slice(0, 4000),
    duration_min: duration,
  };
  if (row.title.length < 2) return "Give the examination a title.";
  if (![row.class_id, row.subject_id, row.category_id].every((x) => UUID.test(x))) return "Choose the class, subject and category.";
  if (!opens || !closes) return "Set the opening and closing date and time.";
  if (closes <= opens) return "The closing time must be after the opening time.";
  if (!Number.isInteger(duration) || duration < 5 || duration > 600) return "Duration must be between 5 and 600 minutes.";
  return { ...row, opens_at: opens.toISOString(), closes_at: closes.toISOString() };
}

export type ExamState = { error?: string; ok?: string } | undefined;

export async function createExam(_: ExamState, f: FormData): Promise<ExamState> {
  await requireAdmin();
  const fields = examFields(f);
  if (typeof fields === "string") return { error: fields };
  const { data: year } = await db().from("zec_academic_years").select("id").eq("is_active", true).maybeSingle();
  if (!year) return { error: "Activate an academic year first (Overview & codes)." };
  const { data, error } = await db().from("zec_exams").insert({ ...fields, academic_year_id: year.id }).select("id").single();
  if (error || !data) return { error: `Could not create: ${error?.message}` };
  await logActivity(null, "admin", "examination created", { title: fields.title });
  redirect(`/admin/zec/exams/${data.id}`);
}

export async function updateExam(_: ExamState, f: FormData): Promise<ExamState> {
  await requireAdmin();
  const id = text(f, "id");
  const fields = examFields(f);
  if (typeof fields === "string") return { error: fields };
  const { data, error } = await db().from("zec_exams").update(fields).eq("id", id).eq("status", "draft").select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Only a draft can be edited. Use Postpone for a published examination." };
  revalidatePath(`/admin/zec/exams/${id}`);
  return { ok: "Saved." };
}

type BankQ = {
  id: string;
  parent_id: string | null;
  sort: number;
  label: string;
  qtype: string;
  prompt: string;
  options: unknown;
  answer: unknown;
  marks: number;
  is_drawing: boolean;
  image_path: string | null;
  marking_points: string;
  model_answer: string;
  explanation: string;
};

/** Copies the chosen bank questions (and the main questions they belong to) into a draft examination. */
async function copyQuestions(examId: string, ids: string[]) {
  const s = db();
  const { data: exam } = await s.from("zec_exams").select("class_id, subject_id, status").eq("id", examId).single();
  if (!exam || exam.status !== "draft") return "Only a draft can be changed.";
  const { data: bank } = await s
    .from("zec_questions")
    .select("id, parent_id, sort, label, qtype, prompt, options, answer, marks, is_drawing, image_path, marking_points, model_answer, explanation")
    .eq("class_id", exam.class_id)
    .eq("subject_id", exam.subject_id)
    .eq("is_archived", false);
  const byId = new Map((bank ?? []).map((q) => [q.id, q as BankQ]));
  const chosen = new Set<string>();
  for (const id of ids) {
    let q = byId.get(id);
    while (q) {
      chosen.add(q.id);
      q = q.parent_id ? byId.get(q.parent_id) : undefined;
    }
  }
  const list = [...chosen].map((id) => byId.get(id)!).sort((a, b) => a.sort - b.sort);
  await s.from("zec_exam_questions").delete().eq("exam_id", examId);
  const newId = new Map<string, string>();
  // Parents first, so parts can point at them.
  const ordered = [...list.filter((q) => !q.parent_id || !chosen.has(q.parent_id))];
  const rest = list.filter((q) => !ordered.includes(q));
  while (rest.length) {
    const i = rest.findIndex((q) => newId.has(q.parent_id!) || ordered.some((o) => o.id === q.parent_id));
    ordered.push(...rest.splice(i < 0 ? 0 : i, 1));
  }
  // Question numbers: kept when the main questions are already 1, 2, 3 … in order (one teacher's paper);
  // otherwise (questions picked from several teachers or papers) renumbered 1, 2, 3 … with parts following.
  const tops = list.filter((q) => !q.parent_id || !chosen.has(q.parent_id));
  const inOrder = tops.every((q, i) => q.label.replace(/\D+/g, "") === String(i + 1));
  const labelOf = new Map<string, string>();
  tops.forEach((q, i) => labelOf.set(q.id, inOrder ? q.label : String(i + 1)));
  for (const q of ordered) {
    if (labelOf.has(q.id)) continue;
    const parent = q.parent_id ? byId.get(q.parent_id) : undefined;
    const pNew = q.parent_id ? (labelOf.get(q.parent_id) ?? "") : "";
    const suffix = parent && q.label.startsWith(parent.label) ? q.label.slice(parent.label.length) : q.label ? `(${q.label.replace(/[()]/g, "")})` : "";
    labelOf.set(q.id, inOrder ? q.label : `${pNew}${suffix}`.slice(0, 20));
  }
  for (const q of ordered) {
    const { data, error } = await s
      .from("zec_exam_questions")
      .insert({
        exam_id: examId,
        source_question_id: q.id,
        parent_eq_id: q.parent_id ? (newId.get(q.parent_id) ?? null) : null,
        sort: list.indexOf(q),
        label: labelOf.get(q.id) ?? q.label,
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
    if (error || !data) return `Could not copy question ${q.label}: ${error?.message}`;
    newId.set(q.id, data.id);
  }
  return null;
}

export async function setExamQuestions(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  const ids = f.getAll("q").map(String).filter((x) => UUID.test(x));
  const problem = await copyQuestions(id, ids);
  if (problem) console.error("[zec] set questions", problem);
  revalidatePath(`/admin/zec/exams/${id}`);
}

export async function setExamPapers(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  const qp = text(f, "question_paper");
  const sp = text(f, "scheme_paper");
  if (!UUID.test(id)) return;
  await db().from("zec_exams").update({ question_paper_id: UUID.test(qp) ? qp : null, scheme_paper_id: UUID.test(sp) ? sp : null }).eq("id", id);
  revalidatePath(`/admin/zec/exams/${id}`);
}

export async function publishExam(_: ExamState, f: FormData): Promise<ExamState> {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return { error: "Unknown examination." };
  const s = db();
  const { data: exam } = await s.from("zec_exams").select("id, title, class_id, status, opens_at, closes_at, duration_min, submission_id").eq("id", id).single();
  if (!exam || exam.status !== "draft") return { error: "Only a draft can be published." };
  if (Date.parse(exam.closes_at) <= Date.now()) return { error: "The closing time has already passed. Change the dates first." };
  const clash = await clashFor(exam.class_id, exam.opens_at, exam.closes_at, id, exam.duration_min);
  if (clash) return { error: `Timetable clash: ${clash} Change the dates so the same learners do not have two examinations at once.` };
  // Refresh the copies from the bank so the latest corrections are included, then freeze.
  const { data: current } = await s.from("zec_exam_questions").select("source_question_id").eq("exam_id", id);
  const ids = (current ?? []).map((r) => r.source_question_id).filter(Boolean) as string[];
  if (!ids.length) return { error: "Add questions before publishing." };
  const problem = await copyQuestions(id, ids);
  if (problem) return { error: problem };
  const { data: qs } = await s.from("zec_exam_questions").select("qtype, marks, is_drawing").eq("exam_id", id);
  const scored = (qs ?? []).filter((q) => q.qtype !== "heading" && !q.is_drawing).reduce((n, q) => n + Number(q.marks), 0);
  if (scored <= 0) return { error: "The examination has no scored marks. Check the marks of the questions." };
  const backup = await backupZec(id);
  const { error } = await s.from("zec_exams").update({ status: "published", published_at: new Date().toISOString() }).eq("id", id).eq("status", "draft");
  if (error) return { error: error.message };
  await notifyClass(exam.class_id, `New examination: ${exam.title}`, `Opens ${show(exam.opens_at)}, closes ${show(exam.closes_at)}.`, "/zec/home?tab=exams");
  await logActivity(null, "admin", "examination published", { title: exam.title, backup: backup.detail });
  if (exam.submission_id) {
    const { data: sub } = await s.from("zec_submissions").select("teacher_id").eq("id", exam.submission_id).maybeSingle();
    await submissionEvent(exam.submission_id, "admin", "published", "", { opens: exam.opens_at });
    await notifyTeacher(sub?.teacher_id ?? null, `Published: ${exam.title}`, `Learners can write it from ${show(exam.opens_at)} to ${show(exam.closes_at)}.`, `/zec/teacher/submissions/${exam.submission_id}`);
  }
  revalidatePath(`/admin/zec/exams/${id}`);
  return { ok: backup.ok ? `Published. Backup saved (${backup.detail}).` : `Published, but the backup FAILED: ${backup.detail}` };
}

export async function postponeExam(_: ExamState, f: FormData): Promise<ExamState> {
  await requireAdmin();
  const id = text(f, "id");
  const opens = ghanaTime(text(f, "opens"));
  const closes = ghanaTime(text(f, "closes"));
  if (!UUID.test(id) || !opens || !closes || closes <= opens) return { error: "Set valid new opening and closing times." };
  const s = db();
  const { data: exam } = await s.from("zec_exams").select("title, class_id, status, opens_at, duration_min, postponed_count, submission_id").eq("id", id).single();
  if (!exam || exam.status !== "published") return { error: "Only a published examination can be postponed." };
  if (Date.parse(exam.opens_at) <= Date.now()) return { error: "This examination has already begun, so it cannot be postponed." };
  const clash = await clashFor(exam.class_id, opens.toISOString(), closes.toISOString(), id, exam.duration_min);
  if (clash) return { error: `Timetable clash: ${clash}` };
  const { error } = await s
    .from("zec_exams")
    .update({ opens_at: opens.toISOString(), closes_at: closes.toISOString(), postponed_count: exam.postponed_count + 1 })
    .eq("id", id);
  if (error) return { error: error.message };
  await notifyClass(exam.class_id, `Postponed: ${exam.title}`, `New time: opens ${show(opens)}, closes ${show(closes)}.`, "/zec/home?tab=exams");
  await logActivity(null, "admin", "examination postponed", { title: exam.title, opens: opens.toISOString(), closes: closes.toISOString() });
  if (exam.submission_id) {
    const { data: sub } = await s.from("zec_submissions").select("teacher_id").eq("id", exam.submission_id).maybeSingle();
    await submissionEvent(exam.submission_id, "admin", "postponed", "", { opens: opens.toISOString() });
    await notifyTeacher(sub?.teacher_id ?? null, `New date: ${exam.title}`, `The examination now opens ${show(opens)} and closes ${show(closes)}.`, `/zec/teacher/submissions/${exam.submission_id}`);
  }
  revalidatePath(`/admin/zec/exams/${id}`);
  return { ok: "Postponed. Learners have been told." };
}

export async function cancelExam(_: ExamState, f: FormData): Promise<ExamState> {
  await requireAdmin();
  const id = text(f, "id");
  const reason = text(f, "reason").slice(0, 300);
  if (!UUID.test(id) || reason.length < 3) return { error: "Give a reason for cancelling." };
  const s = db();
  const { data: exam } = await s.from("zec_exams").select("title, class_id, status, opens_at").eq("id", id).single();
  if (!exam || !["draft", "published"].includes(exam.status)) return { error: "This examination cannot be cancelled." };
  if (exam.status === "published" && Date.parse(exam.opens_at) <= Date.now()) return { error: "This examination has already begun, so it cannot be cancelled." };
  const { error } = await s.from("zec_exams").update({ status: "cancelled", cancel_reason: reason, cancelled_at: new Date().toISOString() }).eq("id", id);
  if (error) return { error: error.message };
  if (exam.status === "published") await notifyClass(exam.class_id, `Cancelled: ${exam.title}`, reason, "/zec/home?tab=exams");
  await logActivity(null, "admin", "examination cancelled", { title: exam.title, reason });
  revalidatePath(`/admin/zec/exams/${id}`);
  return { ok: "Cancelled and archived. Its questions and marking scheme are kept." };
}

/**
 * Sections for the timer on each question. Section A starts at the first question;
 * B and C start at the question numbers given. The paper's duration becomes the
 * total of the section minutes. Leave B and C empty for a one-section paper.
 */
export async function setExamSections(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id)) return;
  const sections: { name: string; from: string; minutes: number }[] = [];
  const aMin = Math.round(Number(f.get("min_A") ?? 0));
  if (aMin >= 1 && aMin <= 600) sections.push({ name: "A", from: "", minutes: aMin });
  for (const n of ["B", "C"]) {
    const from = String(f.get(`from_${n}`) ?? "").replace(/\D+/g, "");
    const min = Math.round(Number(f.get(`min_${n}`) ?? 0));
    if (sections.length && from && min >= 1 && min <= 600) sections.push({ name: n, from, minutes: min });
  }
  const total = sections.reduce((t, x) => t + x.minutes, 0);
  const patch: Record<string, unknown> = { sections: sections.length > 1 ? sections : [] };
  if (total >= 5 && total <= 600) patch.duration_min = total;
  await db().from("zec_exams").update(patch).eq("id", id).eq("status", "draft");
  revalidatePath(`/admin/zec/exams/${id}`);
}

/** When results may be released: hours after the last learner submits (0 = right after the exam is done). */
export async function setResultsWait(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id") ?? "");
  const hours = Math.round(Number(f.get("hours") ?? 48));
  if (!/^[0-9a-f-]{36}$/.test(id) || !Number.isFinite(hours) || hours < 0 || hours > 720) return;
  await db().from("zec_exams").update({ results_wait_hours: hours }).eq("id", id).neq("results_status", "released");
  await logActivity(null, "admin", "results wait changed", { exam: id, hours });
  revalidatePath(`/admin/zec/exams/${id}`);
}

/** Catch-up days (0-7): learners who missed the set time may still start it until closes + days. */
export async function setCatchupDays(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id") ?? "");
  const days = Math.round(Number(f.get("days") ?? 0));
  if (!/^[0-9a-f-]{36}$/.test(id) || !Number.isFinite(days) || days < 0 || days > 7) return;
  await db().from("zec_exams").update({ catchup_days: days }).eq("id", id).in("status", ["draft", "published"]).eq("absences_done", false);
  await logActivity(null, "admin", "catch-up days changed", { exam: id, days });
  revalidatePath(`/admin/zec/exams/${id}`);
}

/** Closes a published examination now: no new starts. Learners already writing keep their full time. */
export async function closeExamNow(f: FormData) {
  await requireAdmin();
  const id = String(f.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id)) return;
  const now = new Date().toISOString();
  const { data } = await db().from("zec_exams").update({ closes_at: now, catchup_days: 0 }).eq("id", id).eq("status", "published").lt("opens_at", now).select("title").maybeSingle();
  // The every-minute clock job marks it closed (and records absences) within a minute.
  if (data) await logActivity(null, "admin", "examination closed early", { title: data.title });
  revalidatePath(`/admin/zec/exams/${id}`);
}
