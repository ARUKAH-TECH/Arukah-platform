import "server-only";
import { db } from "@/server/zec/core";

// A copy of every ZEC table, saved privately each time an examination is
// published (the owner's chosen backup moment). Restoring is done by the
// developer only. Rows of deleted learners are never in later copies; the
// zec_deletions list says which ones to remove again after a restore.
const TABLES = [
  "zec_academic_years", "zec_classes", "zec_subjects", "zec_class_subjects", "zec_categories", "zec_grades", "zec_invite_codes", "zec_learners",
  "zec_id_counters", "zec_requests", "zec_notifications", "zec_papers", "zec_questions", "zec_exams", "zec_exam_questions", "zec_attempts",
  "zec_attempt_events", "zec_answers", "zec_results", "zec_mark_audit", "zec_deletions", "zec_activity",
  "zec_settings", "zec_teachers", "zec_teacher_subjects", "zec_teacher_notifications", "zec_submissions", "zec_submission_events", "zec_fee_payments", "zec_comments", "zec_policy_acceptances",
];

export async function backupZec(examId: string | null): Promise<{ ok: boolean; detail: string }> {
  const s = db();
  const dump: Record<string, unknown[]> = {};
  try {
    for (const t of TABLES) {
      const rows: unknown[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await s.from(t).select("*").range(from, from + 999);
        if (error) throw new Error(`${t}: ${error.message}`);
        rows.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      dump[t] = rows;
    }
    const path = `backups/${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    const body = JSON.stringify({ made_at: new Date().toISOString(), exam_id: examId, tables: dump });
    const { error } = await s.storage.from("zec-files").upload(path, new Blob([body], { type: "application/json" }), { contentType: "application/json" });
    if (error) throw new Error(error.message);
    const detail = `${Object.values(dump).reduce((n, r) => n + r.length, 0)} records, ${Math.round(body.length / 1024)} KB`;
    await s.from("zec_backups").insert({ exam_id: examId, status: "ok", detail, storage_path: path });
    return { ok: true, detail };
  } catch (e) {
    const detail = (e as Error).message.slice(0, 300);
    await s.from("zec_backups").insert({ exam_id: examId, status: "failed", detail });
    return { ok: false, detail };
  }
}
