"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db, logActivity, notify } from "@/server/zec/core";
import { computeResults } from "@/server/zec/results";

const UUID = /^[0-9a-f-]{36}$/;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export type MarkState = { error?: string; ok?: string } | undefined;

export async function saveMarks(_: MarkState, f: FormData): Promise<MarkState> {
  await requireAdmin();
  const examId = text(f, "exam");
  if (!UUID.test(examId)) return { error: "Unknown examination." };
  const s = db();
  const { data: exam } = await s.from("zec_exams").select("title, results_status").eq("id", examId).single();
  if (!exam) return { error: "Unknown examination." };
  const released = exam.results_status === "released";
  const reason = text(f, "reason").slice(0, 300);
  const entries = [...f.entries()].filter(([k, v]) => k.startsWith("m:") && String(v).trim() !== "");
  if (!entries.length) return { error: "No marks entered." };
  const { data: qs } = await s.from("zec_exam_questions").select("id, marks, label").eq("exam_id", examId);
  const maxOf = new Map((qs ?? []).map((q) => [q.id, Number(q.marks)]));
  const changedLearners = new Set<string>();
  let changed = 0;
  for (const [k, v] of entries) {
    const [, attemptId, questionId] = k.split(":");
    if (!UUID.test(attemptId) || !UUID.test(questionId) || !maxOf.has(questionId)) continue;
    const mark = Number(String(v).trim());
    const max = maxOf.get(questionId)!;
    if (!Number.isFinite(mark) || mark < 0 || mark > max) return { error: `A mark must be between 0 and ${max}.` };
    const { data: cur } = await s.from("zec_answers").select("auto_mark, admin_mark").eq("attempt_id", attemptId).eq("question_id", questionId).maybeSingle();
    const old = cur ? Number(cur.admin_mark ?? cur.auto_mark ?? NaN) : NaN;
    if (cur && old === mark && cur.admin_mark != null) continue;
    if (released && !reason) return { error: "Results are already released: give a reason for the correction." };
    const { data: att } = await s.from("zec_attempts").select("learner_id, exam_id").eq("id", attemptId).single();
    if (!att || att.exam_id !== examId) continue;
    await s.from("zec_answers").upsert(
      { attempt_id: attemptId, question_id: questionId, admin_mark: mark, needs_review: false, updated_at: new Date().toISOString() },
      { onConflict: "attempt_id,question_id" },
    );
    await s.from("zec_mark_audit").insert({ attempt_id: attemptId, question_id: questionId, old_mark: Number.isFinite(old) ? old : null, new_mark: mark, reason, after_release: released });
    changedLearners.add(att.learner_id);
    changed += 1;
  }
  if (released && changed) {
    await computeResults(examId);
    for (const l of changedLearners) await notify(l, `Your result was corrected: ${exam.title}`, reason, `/zec/results/${examId}`);
    await logActivity(null, "admin", "marks corrected after release", { exam: exam.title, changed, reason });
  } else if (exam.results_status === "approved" && changed) {
    await computeResults(examId);
  }
  revalidatePath(`/admin/zec/marking/${examId}`);
  return { ok: `${changed} mark(s) saved.` };
}

export async function approveResults(_: MarkState, f: FormData): Promise<MarkState> {
  await requireAdmin();
  const examId = text(f, "exam");
  if (!UUID.test(examId)) return { error: "Unknown examination." };
  const s = db();
  const { data: exam } = await s.from("zec_exams").select("title, status, results_status, results_wait_hours").eq("id", examId).single();
  if (!exam) return { error: "Unknown examination." };
  if (exam.status !== "closed") return { error: "Wait until the examination has closed and every learner has finished." };
  const { data: subs } = await s.from("zec_attempts").select("id, submitted_at").eq("exam_id", examId).eq("status", "submitted");
  if (!subs?.length) return { error: "No learner submitted this examination." };
  const last = Math.max(...subs.map((a) => Date.parse(a.submitted_at!)));
  const wait = Number(exam.results_wait_hours ?? 48);
  const ready = last + wait * 3600_000;
  if (Date.now() < ready) {
    return { error: `The ${wait}-hour review period ends ${new Date(ready).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour12: true, hour: "numeric", minute: "2-digit", timeZone: "Africa/Accra" })}.` };
  }
  const { count } = await s.from("zec_answers").select("attempt_id", { count: "exact", head: true }).in("attempt_id", subs.map((a) => a.id)).eq("needs_review", true);
  if (count) return { error: `${count} answer(s) still need your marks.` };
  const rows = await computeResults(examId);
  await s.from("zec_exams").update({ results_status: "approved", results_approved_at: new Date().toISOString() }).eq("id", examId);
  await logActivity(null, "admin", "results approved", { exam: exam.title, learners: rows.length });
  revalidatePath(`/admin/zec/marking/${examId}`);
  return { ok: `Results approved for ${rows.length} learners. Release them when ready.` };
}

export async function releaseResults(_: MarkState, f: FormData): Promise<MarkState> {
  await requireAdmin();
  const examId = text(f, "exam");
  if (!UUID.test(examId)) return { error: "Unknown examination." };
  const s = db();
  const { data: exam } = await s.from("zec_exams").select("title, results_status").eq("id", examId).single();
  if (!exam || exam.results_status !== "approved") return { error: "Approve the results first." };
  await computeResults(examId);
  await s.from("zec_exams").update({ results_status: "released", released_at: new Date().toISOString() }).eq("id", examId);
  const { data: who } = await s.from("zec_attempts").select("learner_id").eq("exam_id", examId).eq("status", "submitted");
  for (const w of who ?? []) {
    await notify(w.learner_id, `Results released: ${exam.title}`, "Your marks, class position and the marking scheme are ready.", `/zec/results/${examId}`);
  }
  await logActivity(null, "admin", "results released", { exam: exam.title });
  revalidatePath(`/admin/zec/marking/${examId}`);
  return { ok: "Results released to the whole class." };
}

/** One step: approve (when the review time has passed and nothing needs marking) and release to everyone who wrote. */
export async function releaseNow(_: MarkState, f: FormData): Promise<MarkState> {
  await requireAdmin();
  const examId = text(f, "exam");
  if (!UUID.test(examId)) return { error: "Unknown examination." };
  const { data: exam } = await db().from("zec_exams").select("results_status").eq("id", examId).single();
  if (exam?.results_status === "hidden") {
    const a = await approveResults(undefined, f);
    if (a?.error) return a;
  }
  return releaseResults(undefined, f);
}
