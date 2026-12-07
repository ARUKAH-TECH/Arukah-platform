import { db } from "@/server/zec/core";
import { advance, ownAttempt } from "@/server/zec/attempt";

const UUID = /^[0-9a-f-]{36}$/;

// Saves one answer. Refused once the attempt is submitted or its time is over.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { attemptId?: unknown; questionId?: unknown; text?: unknown; choice?: unknown; flagged?: unknown };
  const a = await ownAttempt(body.attemptId);
  if (!a) return Response.json({ error: "not allowed" }, { status: 403 });
  const clock = await advance(a.id);
  if (clock.status !== "in_progress") return Response.json({ ...clock, saved: false });
  if (typeof body.questionId !== "string" || !UUID.test(body.questionId)) return Response.json({ error: "bad question" }, { status: 400 });
  const { data: q } = await db().from("zec_exam_questions").select("id, qtype, is_drawing").eq("id", body.questionId).eq("exam_id", a.exam_id).maybeSingle();
  if (!q || q.qtype === "heading" || q.is_drawing) return Response.json({ error: "bad question" }, { status: 400 });
  const row: Record<string, unknown> = { attempt_id: a.id, question_id: q.id, updated_at: new Date().toISOString() };
  if (typeof body.text === "string") row.answer_text = body.text.slice(0, 20000);
  if (typeof body.choice === "string" || body.choice === null) row.choice = body.choice === null ? null : String(body.choice).slice(0, 10);
  if (typeof body.flagged === "boolean") row.flagged = body.flagged;
  const { error } = await db().from("zec_answers").upsert(row, { onConflict: "attempt_id,question_id" });
  return Response.json({ ...clock, saved: !error }, { headers: { "cache-control": "no-store" } });
}
