import { db } from "@/server/zec/core";
import { examPlan, ownAttempt, roomState } from "@/server/zec/attempt";

const UUID = /^[0-9a-f-]{36}$/;

// Saves one answer: only for the question the learner is on now (each question has its own time).
// Refused once the question's time is over, or the attempt is submitted or its time is over.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { attemptId?: unknown; questionId?: unknown; text?: unknown; choice?: unknown; flagged?: unknown };
  const a = await ownAttempt(body.attemptId);
  if (!a) return Response.json({ error: "not allowed" }, { status: 403 });
  const clock = await roomState(a);
  if (clock.status !== "in_progress") return Response.json({ ...clock, saved: false });
  if (typeof body.questionId !== "string" || !UUID.test(body.questionId)) return Response.json({ error: "bad question" }, { status: 400 });
  if (body.questionId !== clock.currentId && body.questionId !== clock.graceId) {
    // A question the learner skipped (passed without an answer) may still be answered once,
    // while the whole examination's time remains. Answered questions stay locked.
    const { plan } = await examPlan(a.exam_id);
    const at = plan.findIndex((p) => p.id === body.questionId);
    const { data: had } = await db().from("zec_answers").select("answer_text, choice").eq("attempt_id", a.id).eq("question_id", String(body.questionId)).maybeSingle();
    const empty = !had || (!had.choice && !String(had.answer_text ?? "").trim());
    if (at < 0 || at >= clock.index || !empty) return Response.json({ ...clock, saved: false, locked: true }, { headers: { "cache-control": "no-store" } });
  }
  const { data: q } = await db().from("zec_exam_questions").select("id, qtype, is_drawing").eq("id", body.questionId).eq("exam_id", a.exam_id).maybeSingle();
  if (!q || q.qtype === "heading" || q.is_drawing) return Response.json({ error: "bad question" }, { status: 400 });
  const row: Record<string, unknown> = { attempt_id: a.id, question_id: q.id, updated_at: new Date().toISOString() };
  if (typeof body.text === "string") row.answer_text = body.text.slice(0, 20000);
  if (typeof body.choice === "string" || body.choice === null) row.choice = body.choice === null ? null : String(body.choice).slice(0, 10);
  if (typeof body.flagged === "boolean") row.flagged = body.flagged;
  const { error } = await db().from("zec_answers").upsert(row, { onConflict: "attempt_id,question_id" });
  return Response.json({ ...clock, saved: !error }, { headers: { "cache-control": "no-store" } });
}
