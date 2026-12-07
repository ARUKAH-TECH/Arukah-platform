import "server-only";
import { currentLearner, db } from "@/server/zec/core";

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
