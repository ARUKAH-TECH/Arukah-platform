import { classAccess, noClass } from "@/server/zec/classView";
import { computeResults } from "@/server/zec/results";
import { retryTrial } from "@/features/zec/examRoomActions";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db, requireLearner } from "@/server/zec/core";
import { classStats } from "@/server/zec/results";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "My results" };
export const dynamic = "force-dynamic";

type Q = {
  id: string;
  parent_eq_id: string | null;
  label: string;
  qtype: string;
  prompt: string;
  options: string[];
  answer: { correct?: number | boolean; accepted?: string[] } | null;
  marks: number;
  is_drawing: boolean;
  marking_points: string;
  model_answer: string;
  explanation: string;
};

export default async function ResultsPage({ params }: PageProps<"/zec/results/[id]">) {
  const me = await requireLearner();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const s = db();
  const { data: exam } = await s
    .from("zec_exams")
    .select("id, title, class_id, results_status, released_at, is_trial, question_paper_id, scheme_paper_id, zec_subjects(name), zec_categories(name), qp:zec_papers!zec_exams_question_paper_id_fkey(storage_path), sp:zec_papers!zec_exams_scheme_paper_id_fkey(storage_path)")
    .eq("id", id)
    .maybeSingle();
  const { data: attempt } = await s.from("zec_attempts").select("id, status, submitted_at, submit_kind").eq("exam_id", id).eq("learner_id", me.id).maybeSingle();
  if (!exam || !attempt) notFound();
  const showClass = (await classAccess(me.class_id)).showClass;
  if (!showClass) exam.title = noClass(exam.title);
  // Try Test: marked at once (multiple choice) so the learner sees how results look; never ranked.
  if (exam.is_trial && attempt.status === "submitted") {
    const { data: has } = await s.from("zec_results").select("attempt_id").eq("attempt_id", attempt.id).maybeSingle();
    if (!has) await computeResults(id);
  }
  const released = exam.results_status === "released";
  const subject = (exam.zec_subjects as unknown as { name: string }).name;

  if (attempt.status === "absent") {
    return (
      <div className="flex flex-col gap-5">
        <h1 className="text-2xl font-bold tracking-tight">{exam.title}</h1>
        <Card>
          <p>You were marked <strong>absent</strong> for this examination because you did not start it before it closed.</p>
        </Card>
        <Link href="/zec/home" className="text-center text-sm underline">
          Back to my dashboard
        </Link>
      </div>
    );
  }
  if (attempt.status === "in_progress") {
    return (
      <p className="text-center">
        <Link href={`/zec/exam/${id}`} className="underline">
          Continue your examination
        </Link>
      </p>
    );
  }

  const [{ data: qsData }, { data: ans }, { data: mine }, { data: all }] = await Promise.all([
    s.from("zec_exam_questions").select("id, parent_eq_id, label, qtype, prompt, options, answer, marks, is_drawing, marking_points, model_answer, explanation").eq("exam_id", id).order("sort"),
    s.from("zec_answers").select("question_id, answer_text, choice, auto_mark, admin_mark").eq("attempt_id", attempt.id),
    released ? s.from("zec_results").select("total, max_total, pct, grade, position").eq("attempt_id", attempt.id).maybeSingle() : Promise.resolve({ data: null }),
    released ? s.from("zec_results").select("total, max_total").eq("exam_id", id).eq("excluded", false) : Promise.resolve({ data: [] }),
  ]);
  const qs = (qsData ?? []) as Q[];
  const ansOf = new Map((ans ?? []).map((a) => [a.question_id, a]));
  const stats = released ? classStats((all ?? []) as { total: number; max_total: number }[]) : null;

  let qpLink: string | null = null;
  let spLink: string | null = null;
  if (released) {
    const qp = (exam.qp as unknown as { storage_path: string } | null)?.storage_path;
    const sp = (exam.sp as unknown as { storage_path: string } | null)?.storage_path;
    // Downloads go through a route that stamps the ZEC logo and the learner's ZEC ID on every page.
    if (qp?.endsWith(".pdf")) qpLink = `/zec/results/${id}/paper?doc=questions`;
    if (sp?.endsWith(".pdf")) spLink = `/zec/results/${id}/paper?doc=scheme`;
    // JHS 2 and candidates get a class-free ZEC paper made from the typed questions.
    if (!showClass && (qsData ?? []).length) {
      qpLink = `/zec/results/${id}/paper?doc=questions`;
      spLink = `/zec/results/${id}/paper?doc=scheme`;
    }
  }

  const answerText = (q: Q) => {
    const a = ansOf.get(q.id);
    if (!a || (!a.choice && !a.answer_text.trim())) return null;
    if (q.qtype === "mcq") return `${String.fromCharCode(65 + Number(a.choice))}. ${q.options[Number(a.choice)] ?? ""}`;
    if (q.qtype === "tf") return a.choice === "true" ? "True" : "False";
    return a.answer_text;
  };
  const correctText = (q: Q) => {
    if (q.qtype === "mcq" && typeof q.answer?.correct === "number") return `${String.fromCharCode(65 + q.answer.correct)}. ${q.options[q.answer.correct] ?? ""}`;
    if (q.qtype === "tf" && typeof q.answer?.correct === "boolean") return q.answer.correct ? "True" : "False";
    if (q.answer?.accepted?.length) return q.answer.accepted.join(" / ");
    return null;
  };
  const markOf = (q: Q) => {
    const a = ansOf.get(q.id);
    return a ? Number(a.admin_mark ?? a.auto_mark ?? 0) : 0;
  };
  const scored = qs.filter((q) => q.qtype !== "heading" && !q.is_drawing);
  const strong = released ? scored.filter((q) => q.marks > 0 && markOf(q) >= q.marks) : [];
  const weak = released ? scored.filter((q) => q.marks > 0 && markOf(q) < q.marks / 2) : [];

  return (
    <div className={`flex flex-col gap-5 ${released ? "" : "select-none"}`}>
      {!released && <style>{`@media print { body * { visibility: hidden !important; } }`}</style>}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{exam.title}</h1>
        <p className="text-sm text-foreground/70">
          {subject} · {(exam.zec_categories as unknown as { name: string }).name} · submitted{" "}
          {new Date(attempt.submitted_at!).toLocaleString("en-GB", { day: "numeric", month: "short", hour12: true, hour: "numeric", minute: "2-digit", timeZone: "Africa/Accra" })}
          {attempt.submit_kind === "auto" ? " (time ended)" : ""}
        </p>
      </div>

      {!released ? (
        <p className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-950 dark:bg-blue-950/30 dark:text-blue-100">
          Your examination has been submitted. Results are released for the whole class together after checking. Below are your submitted answers; they cannot be changed.
        </p>
      ) : (
        mine && stats && (
          <Card title="My result">
            <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
              {[
                ["Marks", `${Number(mine.total)} / ${Number(mine.max_total)}`],
                ["Percentage", `${Number(mine.pct).toFixed(1)}%`],
                ["Grade", mine.grade || "—"],
                [showClass ? "Class position" : "Position", mine.position ? `${mine.position} of ${stats.count}` : exam.is_trial ? "not ranked (Try Test)" : "not ranked"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-[#0b3d91]/10 p-3">
                  <p className="text-xs text-foreground/60">{k}</p>
                  <p className="text-xl font-bold">{v}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-sm text-foreground/70">
              {showClass ? "Class" : "All learners"}: highest {stats.highest} · lowest {stats.lowest} · average {stats.average} · {stats.count} learners took part. Drawing questions are not included.
            </p>
            <div className="mt-4 flex flex-wrap gap-3 text-sm">
              <a href={`/zec/results/${id}/slip`} className="rounded-full bg-[#0b3d91] px-4 py-2 font-semibold text-white">
                Download result slip (PDF)
              </a>
              {qpLink && (
                <a href={qpLink} className="rounded-full border border-black/15 px-4 py-2 font-semibold dark:border-white/20">
                  Question paper
                </a>
              )}
              {spLink && (
                <a href={spLink} className="rounded-full border border-black/15 px-4 py-2 font-semibold dark:border-white/20">
                  Marking scheme
                </a>
              )}
            </div>
            {(strong.length > 0 || weak.length > 0) && (
              <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                {strong.length > 0 && (
                  <p className="rounded-lg bg-green-50 p-3 text-green-950">
                    💪 <strong>Well done:</strong> full marks in {strong.map((q) => q.label).join(", ")}.
                  </p>
                )}
                {weak.length > 0 && (
                  <p className="rounded-lg bg-amber-50 p-3 text-amber-950">
                    📈 <strong>Practise more:</strong> {weak.map((q) => q.label).join(", ")}. Read the marking scheme and explanations below.
                  </p>
                )}
              </div>
            )}
          </Card>
        )
      )}

      <Card title={released ? "Questions, your answers and the marking scheme" : "My submitted answers"}>
        <ol className="flex flex-col gap-4">
          {qs.map((q) => {
            const mine = answerText(q);
            const m = markOf(q);
            const right = released && q.qtype !== "heading" && !q.is_drawing && m >= q.marks;
            return (
              <li key={q.id} style={{ marginLeft: q.parent_eq_id ? 12 : 0 }} className="border-b border-black/5 pb-3 dark:border-white/10">
                <p className="text-sm">
                  <span className="font-bold">{q.label}</span> <span className="whitespace-pre-line">{q.prompt}</span>
                </p>
                {q.is_drawing && <p className="mt-1 text-xs font-semibold text-amber-800">Drawing question — not included in examination score.</p>}
                {q.qtype !== "heading" && !q.is_drawing && (
                  <div className="mt-2 text-sm">
                    <p className={mine ? "" : "font-semibold text-red-700"}>
                      Your answer: <span className="whitespace-pre-line">{mine ?? "Not answered"}</span>
                    </p>
                    {released && (
                      <>
                        <p className={`mt-1 font-semibold ${right ? "text-green-800" : "text-red-700"}`}>
                          {right ? "✓" : "✗"} {m} / {q.marks}
                        </p>
                        {correctText(q) && <p className="mt-1">Correct answer: {correctText(q)}</p>}
                        {q.marking_points && <p className="mt-1 whitespace-pre-line text-foreground/80">Marking scheme: {q.marking_points}</p>}
                        {!right && q.model_answer && <p className="mt-1 whitespace-pre-line text-foreground/80">A possible answer: {q.model_answer}</p>}
                        {q.explanation && <p className="mt-1 whitespace-pre-line text-foreground/80">Explanation: {q.explanation}</p>}
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </Card>
      {exam.is_trial ? (
        <form action={retryTrial} className="flex flex-col items-center gap-1 text-center">
          <input type="hidden" name="exam" value={id} />
          <button type="submit" className="rounded-lg bg-foreground px-5 py-3 font-semibold text-background">
            🔁 Take the Try Test again
          </button>
          <span className="text-xs text-foreground/60">Practice only: this score is cleared and the test starts fresh (5 minutes).</span>
        </form>
      ) : null}
      <Link href="/zec/home" className="text-center text-sm underline">
        Back to my dashboard
      </Link>
    </div>
  );
}
