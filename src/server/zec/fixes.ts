import "server-only";
import { db } from "@/server/zec/core";

// Missing pictures and marking-scheme answers sent by the teacher, placed by question number (owner, 12 Dec 2026).

/** "Q5", "5", "5(a)", "5 a ii", "5.a.ii" → "5aii": the same key for the teacher's number and the paper's label. */
export const labelKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/^\s*(?:q(?:uestion)?|no)\.?\s*/, "")
    .replace(/[^0-9a-z]+/g, "");

const lines = (s: string) => s.split(/\n+/).map((x) => x.trim()).filter(Boolean);

/** Marking points (and an automatic answer for choice and short questions) from a scheme line. */
export function schemePatch(qtype: string, options: unknown, body: string): Record<string, unknown> {
  const text = body.trim().slice(0, 6000);
  const out: Record<string, unknown> = { marking_points: text };
  const opts = Array.isArray(options) ? options : [];
  const letter = text.match(/^\(?([A-F])\)?[.)]?(?:\s|$)/i)?.[1]?.toUpperCase();
  if (qtype === "mcq" && letter && letter.charCodeAt(0) - 65 < opts.length) out.answer = { correct: letter.charCodeAt(0) - 65 };
  const tf = text.match(/^(true|false)\.?$/i)?.[1]?.toLowerCase();
  if (qtype === "tf" && tf) out.answer = { correct: tf === "true" };
  if (qtype === "gap" || qtype === "short") out.answer = { accepted: lines(text.replace(/\s*\/\s*|\s+or\s+/gi, "\n")).slice(0, 30) };
  return out;
}

/** Places every waiting fix of a submission on its question. Returns how many were placed. */
export async function applyFixes(submissionId: string): Promise<number> {
  const s = db();
  const [{ data: fixes }, { data: qs }, { data: sub }] = await Promise.all([
    s.from("zec_submission_fixes").select("id, label, kind, image_path, scheme_text").eq("submission_id", submissionId).is("applied_at", null).order("created_at"),
    s.from("zec_questions").select("id, label, qtype, options").eq("submission_id", submissionId).eq("is_archived", false),
    s.from("zec_submissions").select("exam_id, zec_exams!zec_submissions_exam_id_fkey(status)").eq("id", submissionId).maybeSingle(),
  ]);
  if (!fixes?.length || !qs?.length) return 0;
  const byKey = new Map(qs.map((q) => [labelKey(q.label ?? ""), q]));
  const examStatus = (sub?.zec_exams as unknown as { status: string } | null)?.status ?? null;
  let placed = 0;
  for (const f of fixes) {
    const q = byKey.get(labelKey(f.label));
    if (!q) {
      await s.from("zec_submission_fixes").update({ note: `No question numbered ${f.label} in the paper yet.` }).eq("id", f.id);
      continue;
    }
    const patch: Record<string, unknown> = f.kind === "image" ? { image_path: f.image_path } : schemePatch(q.qtype, q.options, f.scheme_text ?? "");
    await s.from("zec_questions").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", q.id);
    let note = "";
    if (sub?.exam_id) {
      if (examStatus === "draft") await s.from("zec_exam_questions").update(patch).eq("exam_id", sub.exam_id).eq("source_question_id", q.id);
      else note = "The examination was already published: ZIVA will add this to it.";
    }
    await s.from("zec_submission_fixes").update({ applied_at: new Date().toISOString(), question_id: q.id, note }).eq("id", f.id);
    placed++;
  }
  return placed;
}
