import "server-only";
import { currentLearner, db } from "@/server/zec/core";
import { buildPlan, position, type PlanItem, type PlanQ } from "@/server/zec/plan";

const UUID = /^[0-9a-f-]{36}$/;

/** The signed-in learner's own attempt, or null. */
export async function ownAttempt(attemptId: unknown) {
  if (typeof attemptId !== "string" || !UUID.test(attemptId)) return null;
  const me = await currentLearner();
  if (!me) return null;
  const { data } = await db().from("zec_attempts").select("id, exam_id, learner_id, status").eq("id", attemptId).eq("learner_id", me.id).maybeSingle();
  return data;
}

/** Moves the server clock forward for a live signal; returns time left and status. */
export async function advance(attemptId: string) {
  const { data, error } = await db().rpc("zec_advance", { p_attempt: attemptId, p_now: new Date().toISOString(), p_signal: true });
  if (error) throw new Error(error.message);
  const row = (Array.isArray(data) ? data[0] : data) as { remaining_ms: number; status: string } | null;
  return { remaining: Number(row?.remaining_ms ?? 0), status: row?.status ?? "submitted" };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Marks what a machine can mark: multiple choice, true/false and matched short answers. */
export async function autoMark(attemptId: string) {
  const s = db();
  const { data: attempt } = await s.from("zec_attempts").select("exam_id").eq("id", attemptId).single();
  if (!attempt) return;
  const [{ data: qs }, { data: answers }] = await Promise.all([
    s.from("zec_exam_questions").select("id, qtype, answer, marks, is_drawing").eq("exam_id", attempt.exam_id),
    s.from("zec_answers").select("question_id, answer_text, choice, auto_mark, admin_mark").eq("attempt_id", attemptId),
  ]);
  const ans = new Map((answers ?? []).map((a) => [a.question_id, a]));
  const rows: Record<string, unknown>[] = [];
  for (const q of qs ?? []) {
    if (q.qtype === "heading" || q.is_drawing) continue;
    const a = ans.get(q.id);
    const key = q.answer as { correct?: number | boolean; accepted?: string[] } | null;
    let mark: number | null = null;
    let review = false;
    const blank = !a || (!a.choice && !a.answer_text.trim());
    if (blank) mark = 0;
    else if (q.qtype === "mcq" && typeof key?.correct === "number") mark = Number(a!.choice) === key.correct ? Number(q.marks) : 0;
    else if (q.qtype === "tf" && typeof key?.correct === "boolean") mark = a!.choice === String(key.correct) ? Number(q.marks) : 0;
    else if ((q.qtype === "gap" || q.qtype === "short") && key?.accepted?.length) {
      const given = norm(a!.answer_text);
      if (key.accepted.some((x) => norm(x) === given)) mark = Number(q.marks);
      else review = true; // may be a valid wording: the admin decides
    } else review = true; // essays, practicals, or no answer key
    rows.push({
      attempt_id: attemptId,
      question_id: q.id,
      answer_text: a?.answer_text ?? "",
      choice: a?.choice ?? null,
      auto_mark: mark,
      needs_review: review && a?.admin_mark == null,
      updated_at: new Date().toISOString(),
    });
  }
  if (rows.length) await s.from("zec_answers").upsert(rows, { onConflict: "attempt_id,question_id" });
}

// ---------- timer for each question


const planCache = new Map<string, { at: number; plan: PlanItem[]; durationMs: number }>();

/** The question-by-question timing for an examination (questions are frozen once published). */
export async function examPlan(examId: string): Promise<{ plan: PlanItem[]; durationMs: number }> {
  const hit = planCache.get(examId);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit;
  const s = db();
  const [{ data: exam }, { data: qs }] = await Promise.all([
    s.from("zec_exams").select("duration_min, sections").eq("id", examId).single(),
    s.from("zec_exam_questions").select("id, parent_eq_id, label, qtype, marks, is_drawing").eq("exam_id", examId).order("sort"),
  ]);
  const durationMin = Number(exam?.duration_min ?? 0);
  const value = { at: Date.now(), plan: buildPlan((qs ?? []) as PlanQ[], exam?.sections, durationMin), durationMs: durationMin * 60_000 };
  planCache.set(examId, value);
  return value;
}

/** Clock + current question for a live attempt. */
export async function roomState(attempt: { id: string; exam_id: string }) {
  const clock = await advance(attempt.id);
  const [{ plan, durationMs }, { data: a }] = await Promise.all([examPlan(attempt.exam_id), db().from("zec_attempts").select("q_index, q_started_ms").eq("id", attempt.id).single()]);
  const elapsed = durationMs - clock.remaining;
  const pos = position(plan, elapsed, Number(a?.q_index ?? 0), a?.q_started_ms == null ? null : Number(a.q_started_ms));
  // The answer typed in the last seconds of a question that ran out of time still saves for 5 seconds after it closes.
  const prev = pos.index > 0 && pos.timedOut ? plan[pos.index - 1] : null;
  const graceId = prev && elapsed - pos.start < 5_000 ? prev.id : null;
  return { ...clock, index: pos.index, left: pos.left, count: plan.length, currentId: plan[pos.index]?.id ?? null, graceId, elapsed };
}
