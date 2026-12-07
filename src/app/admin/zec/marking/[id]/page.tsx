import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { autoMark } from "@/server/zec/attempt";
import { classStats, computeResults } from "@/server/zec/results";
import { AdminShell } from "@/features/admin/AdminShell";
import { ActionForm } from "@/features/zec/ActionForm";
import { releaseNow, saveMarks } from "@/features/zec/markingActions";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { ZecNav, box, when } from "../../ZecNav";

export const metadata: Metadata = { title: "ZEC marking" };
export const dynamic = "force-dynamic";

type Q = { id: string; label: string; qtype: string; prompt: string; options: string[]; answer: { correct?: number | boolean; accepted?: string[] } | null; marks: number; is_drawing: boolean; marking_points: string; model_answer: string };
type A = { attempt_id: string; question_id: string; answer_text: string; choice: string | null; auto_mark: number | null; admin_mark: number | null; needs_review: boolean };

function shown(q: Q, a: A | undefined) {
  if (!a || (!a.choice && !a.answer_text.trim())) return "(no answer)";
  if (q.qtype === "mcq") return `${String.fromCharCode(65 + Number(a.choice))}. ${q.options[Number(a.choice)] ?? ""}`;
  if (q.qtype === "tf") return a.choice === "true" ? "True" : "False";
  return a.answer_text;
}

export default async function ZecMarking({ params, searchParams }: PageProps<"/admin/zec/marking/[id]">) {
  const admin = await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const s = db();
  const { data: exam } = await s.from("zec_exams").select("id, title, status, results_status, results_wait_hours, released_at, zec_classes(name), zec_subjects(name)").eq("id", id).maybeSingle();
  if (!exam) notFound();
  const { data: attempts } = await s
    .from("zec_attempts")
    .select("id, status, submitted_at, submit_kind, zec_learners(ziva_id)")
    .eq("exam_id", id)
    .order("submitted_at");
  const subs = (attempts ?? []).filter((a) => a.status === "submitted") as unknown as { id: string; submitted_at: string; submit_kind: string; zec_learners: { ziva_id: string } }[];
  await Promise.all(subs.map((a) => autoMark(a.id))); // idempotent: keeps your own marks
  // Provisional results for you (and the teacher) to check before release.
  if (subs.length && exam.results_status !== "released") await computeResults(id);
  const [{ data: qsData }, { data: ansData }, { data: results }] = await Promise.all([
    s.from("zec_exam_questions").select("id, label, qtype, prompt, options, answer, marks, is_drawing, marking_points, model_answer").eq("exam_id", id).order("sort"),
    subs.length ? s.from("zec_answers").select("attempt_id, question_id, answer_text, choice, auto_mark, admin_mark, needs_review").in("attempt_id", subs.map((a) => a.id)) : Promise.resolve({ data: [] }),
    s.from("zec_results").select("attempt_id, total, max_total, pct, grade, position").eq("exam_id", id).order("position"),
  ]);
  const qs = ((qsData ?? []) as Q[]).filter((q) => q.qtype !== "heading");
  const ans = (ansData ?? []) as A[];
  const ansOf = (attemptId: string, qid: string) => ans.find((a) => a.attempt_id === attemptId && a.question_id === qid);
  const review = ans.filter((a) => a.needs_review).length;
  const onlyReview = sp.all !== "1";
  const last = subs.length ? Math.max(...subs.map((a) => Date.parse(a.submitted_at))) : 0;
  const waitH = Number(exam.results_wait_hours ?? 48);
  const ready = last ? last + waitH * 3600_000 : 0;
  const zivaOf = new Map(subs.map((a) => [a.id, a.zec_learners.ziva_id]));
  const stats = classStats((results ?? []) as { total: number; max_total: number }[]);
  const released = exam.results_status === "released";

  return (
    <AdminShell email={admin.email}>
      <Link href="/admin/zec/marking" className="text-sm underline">
        ← All examinations
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">✅ {exam.title}</h1>
      <p className="text-sm text-foreground/70">
        {(exam.zec_classes as unknown as { name: string }).name} · {(exam.zec_subjects as unknown as { name: string }).name} · {exam.status} · results{" "}
        <strong>{exam.results_status}</strong>
      </p>
      <ZecNav active="marking" />

      <section className={`${box} mt-6`}>
        <ul className="space-y-1 text-sm">
          <li>
            {subs.length} submitted · {(attempts ?? []).filter((a) => a.status === "absent").length} absent · {(attempts ?? []).filter((a) => a.status === "in_progress").length} still writing
          </li>
          <li className={review ? "font-semibold text-amber-800" : "text-green-800"}>{review ? `${review} answer(s) need your marks` : "All answers have marks."}</li>
          {ready > 0 && waitH > 0 && <li>Review period ({waitH} hours) {Date.now() >= ready ? "has ended" : `ends ${when(new Date(ready).toISOString())}`}</li>}
        </ul>
        <div className="mt-4 flex flex-wrap gap-3">
          {!released && subs.length > 0 && (
            <ActionForm action={releaseNow} submit="📢 Release results" buttonClass={primaryButtonClasses}>
              <input type="hidden" name="exam" value={id} />
            </ActionForm>
          )}
          {released && <p className="text-sm font-semibold text-green-800">Released {when(exam.released_at)}. Corrections below notify the learner.</p>}
        </div>
        <p className="mt-4 flex flex-wrap gap-3 text-sm">
          <a href={`/api/zec/export?type=class&exam=${id}&format=xlsx`} className="underline">
            Class results (Excel)
          </a>
          <a href={`/api/zec/export?type=class&exam=${id}&format=pdf`} className="underline">
            Class results (PDF)
          </a>
          <a href={`/api/zec/export?type=questions&exam=${id}&format=xlsx`} className="underline">
            Question analysis (Excel)
          </a>
          <a href={`/api/zec/export?type=questions&exam=${id}&format=pdf`} className="underline">
            Question analysis (PDF)
          </a>
          <a href={`/api/zec/export?type=participation&exam=${id}&format=xlsx`} className="underline">
            Participation (Excel)
          </a>
          <a href={`/api/zec/export?type=participation&exam=${id}&format=pdf`} className="underline">
            Participation (PDF)
          </a>
        </p>
      </section>

      {(results ?? []).length > 0 && stats && (
        <section className={`${box} mt-6`}>
          <h2 className="font-semibold">Class results {released ? "" : "(marked by the system — check, then release)"}</h2>
          <p className="mt-1 text-sm text-foreground/70">
            Out of {stats.max} · highest {stats.highest} · lowest {stats.lowest} · average {stats.average} · {stats.count} learners
          </p>
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="text-left text-foreground/60">
                <th className="py-1">Pos.</th>
                <th>ZEC ID</th>
                <th>Total</th>
                <th>%</th>
                <th>Grade</th>
              </tr>
            </thead>
            <tbody>
              {(results ?? []).map((r) => (
                <tr key={r.attempt_id} className="border-t border-black/5 dark:border-white/10">
                  <td className="py-1">{r.position}</td>
                  <td className="font-mono">{zivaOf.get(r.attempt_id)}</td>
                  <td>{Number(r.total)}</td>
                  <td>{Number(r.pct).toFixed(1)}</td>
                  <td>{r.grade || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {subs.length > 0 && (
        <section className="mt-6">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{onlyReview ? (review ? "Answers that need your marks" : "Nothing to type: the system marked everything") : "Change any mark"}</h2>
            <Link href={`/admin/zec/marking/${id}${onlyReview ? "?all=1" : ""}`} className="text-sm underline">
              {onlyReview ? "Change a mark" : "Back"}
            </Link>
          </div>
          {onlyReview && (
            <div className={`${box} mt-3 overflow-x-auto`}>
              <p className="text-sm font-semibold">Marked automatically from the marking scheme</p>
              <table className="mt-2 text-sm">
                <thead>
                  <tr className="text-left text-foreground/60">
                    <th className="pr-3">ZEC ID</th>
                    {qs.filter((q) => !q.is_drawing).map((q) => (
                      <th key={q.id} className="px-1 text-center">
                        {q.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {subs.map((a) => (
                    <tr key={a.id} className="border-t border-black/5 dark:border-white/10">
                      <td className="pr-3 font-mono text-xs">{a.zec_learners.ziva_id}</td>
                      {qs.filter((q) => !q.is_drawing).map((q) => {
                        const x = ansOf(a.id, q.id);
                        const m = x?.admin_mark ?? x?.auto_mark;
                        return (
                          <td key={q.id} className="px-1 text-center">
                            {x?.needs_review ? "✍️" : m == null ? "–" : Number(m) >= Number(q.marks) ? "✅" : Number(m) > 0 ? "½" : "❌"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-foreground/60">✅ right · ❌ wrong · ✍️ needs your mark below. To change a mark, tap &quot;Change a mark&quot;.</p>
            </div>
          )}
          {(!onlyReview || review > 0) && (
          <ActionForm action={saveMarks} submit="Save marks" className="mt-3 flex flex-col gap-4" buttonClass={`${primaryButtonClasses} sticky bottom-3`}>
            <input type="hidden" name="exam" value={id} />
            {qs.map((q) => {
              const items = subs.filter((a) => !onlyReview || ansOf(a.id, q.id)?.needs_review);
              if (!items.length) return null;
              return (
                <div key={q.id} className={box}>
                  <p className="text-sm font-semibold">
                    {q.label} · {Number(q.marks)} mark(s) {q.is_drawing && "· drawing, not scored"}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-sm">{q.prompt}</p>
                  {(q.marking_points || q.model_answer || q.answer) && (
                    <div className="mt-2 rounded-lg bg-green-50 p-2 text-xs text-green-950">
                      {q.qtype === "mcq" && typeof q.answer?.correct === "number" && <p>Correct: {String.fromCharCode(65 + q.answer.correct)}</p>}
                      {q.qtype === "tf" && typeof q.answer?.correct === "boolean" && <p>Correct: {q.answer.correct ? "True" : "False"}</p>}
                      {q.answer?.accepted?.length ? <p>Accepted: {q.answer.accepted.join(" / ")}</p> : null}
                      {q.marking_points && <p className="whitespace-pre-line">Marking points: {q.marking_points}</p>}
                      {q.model_answer && <p className="whitespace-pre-line">Model answer: {q.model_answer}</p>}
                    </div>
                  )}
                  {!q.is_drawing && (
                    <ul className="mt-3 flex flex-col gap-2">
                      {items.map((a) => {
                        const x = ansOf(a.id, q.id);
                        const current = x?.admin_mark ?? x?.auto_mark;
                        return (
                          <li key={a.id} className={`rounded-lg border p-2 text-sm ${x?.needs_review ? "border-amber-500" : "border-black/10 dark:border-white/10"}`}>
                            <p className="font-mono text-xs font-semibold">{a.zec_learners.ziva_id}</p>
                            <p className="mt-1 whitespace-pre-line">{shown(q, x)}</p>
                            <label className="mt-2 flex items-center gap-2 text-xs">
                              Mark (0–{Number(q.marks)})
                              <input
                                name={`m:${a.id}:${q.id}`}
                                type="number"
                                step="0.5"
                                min={0}
                                max={Number(q.marks)}
                                defaultValue={onlyReview || current == null ? "" : Number(current)}
                                className={`${fieldClasses} mt-0 w-24`}
                              />
                              {x?.admin_mark == null && x?.auto_mark != null && <span className="text-foreground/60">marked automatically</span>}
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
            {released && (
              <label className="text-sm">
                Reason for the correction (required after release; shown to the learner)
                <input name="reason" className={fieldClasses} />
              </label>
            )}
          </ActionForm>
          )}
        </section>
      )}
      <p className="mt-6 text-sm">
        <Link href={`/admin/zec/exams/${id}`} className={secondaryButtonClasses}>
          Examination details
        </Link>
      </p>
    </AdminShell>
  );
}
