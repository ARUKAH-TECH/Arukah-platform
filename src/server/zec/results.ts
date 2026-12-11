import "server-only";
import { db } from "@/server/zec/core";

export type ScoredQuestion = { id: string; marks: number };

/** Questions that count: not headings, not drawing questions. */
export async function scoredQuestions(examId: string): Promise<ScoredQuestion[]> {
  const { data } = await db().from("zec_exam_questions").select("id, qtype, marks, is_drawing").eq("exam_id", examId);
  return (data ?? []).filter((q) => q.qtype !== "heading" && !q.is_drawing).map((q) => ({ id: q.id, marks: Number(q.marks) }));
}

export async function gradeFor(pct: number): Promise<string> {
  const { data } = await db().from("zec_grades").select("grade, min_pct").order("min_pct", { ascending: false });
  return (data ?? []).find((g) => pct >= Number(g.min_pct))?.grade ?? "";
}

/**
 * Totals, percentages, grades and class positions for every submitted attempt.
 * Drawing questions are left out of both the score and the maximum.
 * Positions use standard competition ranking: 1, 1, 3.
 */
export async function computeResults(examId: string) {
  const s = db();
  const qs = await scoredQuestions(examId);
  const max = qs.reduce((n, q) => n + q.marks, 0);
  const ids = new Set(qs.map((q) => q.id));
  const { data: attempts } = await s.from("zec_attempts").select("id, zec_learners(is_monitor)").eq("exam_id", examId).eq("status", "submitted");
  // The Director's monitoring learner gets a mark but is left out of positions and class statistics.
  const { data: ex } = await s.from("zec_exams").select("is_trial").eq("id", examId).maybeSingle();
  const trial = Boolean(ex?.is_trial);
  const monitor = new Set(((attempts ?? []) as unknown as { id: string; zec_learners: { is_monitor: boolean } | null }[]).filter((a) => a.zec_learners?.is_monitor).map((a) => a.id));
  const { data: grades } = await s.from("zec_grades").select("grade, min_pct").order("min_pct", { ascending: false });
  const rows: { attempt_id: string; exam_id: string; total: number; max_total: number; pct: number; grade: string; position: number; computed_at: string; excluded: boolean }[] = [];
  for (const a of attempts ?? []) {
    const { data: ans } = await s.from("zec_answers").select("question_id, auto_mark, admin_mark").eq("attempt_id", a.id);
    let total = 0;
    for (const x of ans ?? []) if (ids.has(x.question_id)) total += Number(x.admin_mark ?? x.auto_mark ?? 0);
    const pct = max > 0 ? Math.round((total / max) * 10000) / 100 : 0;
    const grade = (grades ?? []).find((g) => pct >= Number(g.min_pct))?.grade ?? "";
    rows.push({ attempt_id: a.id, exam_id: examId, total: Math.round(total * 10) / 10, max_total: max, pct, grade, position: 0, computed_at: new Date().toISOString(), excluded: trial || monitor.has(a.id) });
  }
  const ranked = rows.filter((r) => !r.excluded).sort((a, b) => b.total - a.total);
  ranked.forEach((r, i) => (r.position = i > 0 && r.total === ranked[i - 1].total ? ranked[i - 1].position : i + 1));
  if (rows.length) await s.from("zec_results").upsert(rows, { onConflict: "attempt_id" });
  return rows;
}

export function classStats(rows: { total: number; max_total: number }[]) {
  if (!rows.length) return null;
  const totals = rows.map((r) => Number(r.total));
  return {
    highest: Math.max(...totals),
    lowest: Math.min(...totals),
    average: Math.round((totals.reduce((a, b) => a + b, 0) / totals.length) * 10) / 10,
    count: rows.length,
    max: Number(rows[0].max_total),
  };
}
