import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { setExamPapers, setExamQuestions } from "@/features/zec/examActions";
import { CancelForm, ExamForm, PostponeForm, PublishForm } from "@/features/zec/ExamForms";
import { closeExamNow, setCatchupDays, setExamSections, setResultsWait } from "@/features/zec/examActions";
import { buildPlan, cleanSections } from "@/server/zec/plan";

import { ZecNav, box, when } from "../../ZecNav";

export const metadata: Metadata = { title: "ZEC examination" };
export const dynamic = "force-dynamic";

const local = (iso: string) => new Date(iso).toISOString().slice(0, 16); // Ghana = UTC

export default async function ZecExam({ params }: PageProps<"/admin/zec/exams/[id]">) {
  const admin = await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const s = db();
  const { data: exam } = await s
    .from("zec_exams")
    .select("*, zec_classes(name), zec_subjects(name), zec_categories(name)")
    .eq("id", id)
    .maybeSingle();
  if (!exam) notFound();
  const [{ data: classes }, { data: subjects }, { data: categories }, { data: eqs }, { data: bank }, { data: papers }, { data: backups }, { count: started }] = await Promise.all([
    s.from("zec_classes").select("id, name").eq("is_active", true).order("sort"),
    s.from("zec_subjects").select("id, name").eq("status", "active").order("name"),
    s.from("zec_categories").select("id, name").eq("is_active", true).order("sort"),
    s.from("zec_exam_questions").select("id, source_question_id, label, qtype, prompt, marks, is_drawing, parent_eq_id").eq("exam_id", id).order("sort"),
    s
      .from("zec_questions")
      .select("id, label, qtype, prompt, marks, is_drawing, parent_id, marking_points, answer")
      .eq("class_id", exam.class_id)
      .eq("subject_id", exam.subject_id)
      .eq("is_archived", false)
      .order("sort"),
    s.from("zec_papers").select("id, title, kind").order("created_at", { ascending: false }).limit(100),
    s.from("zec_backups").select("status, detail, at").eq("exam_id", id).order("at", { ascending: false }).limit(3),
    s.from("zec_attempts").select("id", { count: "exact", head: true }).eq("exam_id", id).neq("status", "absent"),
  ]);
  const inExam = new Set((eqs ?? []).map((q) => q.source_question_id));
  const scored = (eqs ?? []).filter((q) => q.qtype !== "heading" && !q.is_drawing).reduce((n, q) => n + Number(q.marks), 0);
  const drawing = (eqs ?? []).filter((q) => q.is_drawing).reduce((n, q) => n + Number(q.marks), 0);
  const isDraft = exam.status === "draft";
  const notStarted = Date.parse(exam.opens_at) > Date.now();

  return (
    <AdminShell email={admin.email}>
      <Link href="/admin/zec/exams" className="text-sm underline">
        ← All examinations
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{exam.title}</h1>
      <p className="text-sm text-foreground/70">
        {exam.zec_classes.name} · {exam.zec_subjects.name} · {exam.zec_categories.name} · <strong>{exam.status}</strong>
        {exam.postponed_count ? ` · postponed ${exam.postponed_count}×` : ""}
      </p>
      <ZecNav active="exams" />
      {exam.submission_id && isDraft && (
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border-2 border-green-600 bg-green-50 p-4 text-green-950">
          <p className="text-lg font-bold">✅ Approved. Next: publish</p>
          <p className="text-sm">
            Opens <strong>{when(exam.opens_at)}</strong> · {exam.duration_min} minutes · open to all learners. Learners see only the questions; the marking
            scheme stays hidden until results are released.
          </p>
          <PublishForm id={id} />
        </div>
      )}
      {exam.submission_id && !isDraft && (
        <p className="mt-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-950">
          From a{" "}
          <a href={`/admin/zec/submissions/${exam.submission_id}`} className="font-semibold underline">
            teacher submission
          </a>
          .
        </p>
      )}

      {exam.results_status !== "released" && (
        <section className={`${box} mt-6 flex flex-col gap-3`}>
          {!exam.absences_done && exam.status !== "closed" && exam.status !== "cancelled" && (
            <form action={setCatchupDays} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="id" value={id} />
              <label className="text-sm">
                Catch-up days for learners who missed it
                <select name="days" defaultValue={String(exam.catchup_days ?? 0)} className={fieldClasses}>
                  <option value="0">None</option>
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <option key={d} value={d}>
                      {d} day{d === 1 ? "" : "s"} (until {when(new Date(Date.parse(exam.closes_at) + d * 86_400_000).toISOString())})
                    </option>
                  ))}
                </select>
              </label>
              <button className={secondaryButtonClasses}>Save</button>
            </form>
          )}
          <form action={setResultsWait} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={id} />
            <label className="text-sm">
              Results can be released
              <select name="hours" defaultValue={String(exam.results_wait_hours ?? 48)} className={fieldClasses}>
                <option value="0">right after the exam is done</option>
                <option value="24">24 hours after</option>
                <option value="48">48 hours after (normal)</option>
              </select>
            </label>
            <button className={secondaryButtonClasses}>Save</button>
          </form>
          {exam.status === "published" && Date.parse(exam.opens_at) < Date.now() && (
            <form action={closeExamNow}>
              <input type="hidden" name="id" value={id} />
              <button className={secondaryButtonClasses}>⏹ Close this exam now (learners already writing keep their time)</button>
            </form>
          )}
        </section>
      )}

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Summary</h2>
        <ul className="mt-2 space-y-1 text-sm">
          <li>
            Opens {when(exam.opens_at)} · closes {when(exam.closes_at)}
            {exam.catchup_days ? ` · catch-up until ${when(new Date(Date.parse(exam.closes_at) + exam.catchup_days * 86_400_000).toISOString())}` : ""} · {exam.duration_min} minutes for each learner
          </li>
          <li>
            Scored out of <strong>{scored}</strong> marks{drawing ? ` (drawing questions worth ${drawing} marks are shown but not scored)` : ""}
          </li>
          <li>{(eqs ?? []).length} questions and parts</li>
          {exam.status === "cancelled" && <li className="text-red-700">Cancelled: {exam.cancel_reason}</li>}
          {(started ?? 0) > 0 && <li>{started} learner(s) have started or finished</li>}
        </ul>
        {exam.status !== "draft" && (
          <p className="mt-3 flex flex-wrap gap-3 text-sm">
            <Link href={`/admin/zec/monitor?exam=${id}`} className="font-semibold underline">
              Live monitoring
            </Link>
            <Link href={`/admin/zec/marking/${id}`} className="font-semibold underline">
              Marking & results
            </Link>
          </p>
        )}
        {(backups ?? []).map((b, i) => (
          <p key={i} className={`mt-2 text-xs ${b.status === "ok" ? "text-green-800" : "font-semibold text-red-700"}`}>
            Backup {b.status === "ok" ? "saved" : "FAILED"} {when(b.at)} · {b.detail}
          </p>
        ))}
      </section>

      {isDraft && (
        <>
          <section className={`${box} mt-6`}>
            <h2 className="font-semibold">Details</h2>
            <div className="mt-3">
              <ExamForm
                v={{ id, title: exam.title, class_id: exam.class_id, subject_id: exam.subject_id, category_id: exam.category_id, instructions: exam.instructions, opens: local(exam.opens_at), closes: local(exam.closes_at), duration_min: exam.duration_min }}
                classes={classes ?? []}
                subjects={subjects ?? []}
                categories={categories ?? []}
              />
            </div>
          </section>

          <SectionsForm id={id} sections={exam.sections} duration={exam.duration_min} />

          <section className={`${box} mt-6`}>
            <h2 className="font-semibold">Questions from the bank</h2>
            <p className="mt-1 text-sm text-foreground/70">
              Tick the questions for this paper. A part brings its main question with it.{" "}
              <Link href={`/admin/zec/bank?class=${exam.class_id}&subject=${exam.subject_id}`} className="underline">
                Open the bank
              </Link>
            </p>
            {(bank ?? []).length === 0 ? (
              <p className="mt-3 text-sm">No questions in the bank for this class and subject yet.</p>
            ) : (
              <form action={setExamQuestions} className="mt-3">
                <input type="hidden" name="id" value={id} />
                <ul className="max-h-[60vh] space-y-1 overflow-y-auto rounded-lg border border-black/10 p-2 text-sm dark:border-white/10">
                  {(bank ?? []).map((q) => (
                    <li key={q.id} style={{ marginLeft: q.parent_id ? 16 : 0 }}>
                      <label className="flex items-start gap-2">
                        <input type="checkbox" name="q" value={q.id} defaultChecked={inExam.has(q.id)} className="mt-1 h-4 w-4" />
                        <span>
                          <span className="font-mono font-semibold">{q.label || "—"}</span> {q.prompt.slice(0, 120)}
                          <span className="text-foreground/60">
                            {q.qtype !== "heading" ? ` · ${Number(q.marks)} mk` : ""}
                            {q.is_drawing ? " · drawing" : ""}
                            {q.qtype !== "heading" && !q.is_drawing && !q.answer && !q.marking_points ? " · ⚠ no answer" : ""}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
                <button className={`${primaryButtonClasses} mt-3`}>Save question selection</button>
              </form>
            )}
          </section>

          <section className={`${box} mt-6`}>
            <h2 className="font-semibold">Original PDFs (optional)</h2>
            <form action={setExamPapers} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <input type="hidden" name="id" value={id} />
              {(
                [
                  ["question_paper", "Question paper", "questions", exam.question_paper_id],
                  ["scheme_paper", "Marking scheme", "scheme", exam.scheme_paper_id],
                ] as const
              ).map(([name, label, kind, val]) => (
                <label key={name} className="text-sm">
                  {label}
                  <select name={name} defaultValue={val ?? ""} className={fieldClasses}>
                    <option value="">— none —</option>
                    {(papers ?? [])
                      .filter((p) => p.kind === kind)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                  </select>
                </label>
              ))}
              <button className={secondaryButtonClasses}>Save</button>
            </form>
            <p className="mt-2 text-xs text-foreground/60">Learners can download these only after results are released.</p>
          </section>

          <section className={`${box} mt-6`}>
            <h2 className="font-semibold">Publish</h2>
            <div className="mt-3">
              <PublishForm id={id} />
            </div>
          </section>
        </>
      )}

      {!isDraft && (
        <section className={`${box} mt-6`}>
          <h2 className="font-semibold">The paper (frozen)</h2>
          <ol className="mt-2 space-y-1 text-sm">
            {(eqs ?? []).map((q) => (
              <li key={q.id} style={{ marginLeft: q.parent_eq_id ? 16 : 0 }}>
                <span className="font-mono font-semibold">{q.label}</span> {q.prompt.slice(0, 140)}
                <span className="text-foreground/60">
                  {q.qtype !== "heading" ? ` · ${Number(q.marks)} mk` : ""}
                  {q.is_drawing ? " · drawing, not scored" : ""}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {exam.status === "published" && notStarted && (
        <section className={`${box} mt-6`}>
          <h2 className="font-semibold">Postpone or cancel (only before it opens)</h2>
          <div className="mt-3 grid gap-6 sm:grid-cols-2">
            <PostponeForm id={id} opens={local(exam.opens_at)} closes={local(exam.closes_at)} />
            <CancelForm id={id} />
          </div>
        </section>
      )}
      {isDraft && (
        <section className={`${box} mt-6`}>
          <h2 className="font-semibold">Cancel this draft</h2>
          <div className="mt-3">
            <CancelForm id={id} />
          </div>
        </section>
      )}
    </AdminShell>
  );
}

/** Section A / B / C minutes for the timer on each question, with a preview of each question's time. */
async function SectionsForm({ id, sections, duration }: { id: string; sections: unknown; duration: number }) {
  const secs = cleanSections(sections, duration);
  const get = (n: string) => secs.find((x) => x.name === n);
  const { data: qs } = await db().from("zec_exam_questions").select("id, parent_eq_id, label, qtype, marks, is_drawing").eq("exam_id", id).order("sort");
  const plan = buildPlan((qs ?? []) as never, sections, duration);
  const labelOf = new Map((qs ?? []).map((q) => [q.id, q.label]));
  const sec = (ms: number) => (ms >= 60_000 ? `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s` : `${Math.round(ms / 1000)} s`);
  return (
    <section className={`${box} mt-6`}>
      <h2 className="font-semibold">Sections and the timer for each question</h2>
      <p className="mt-1 text-sm text-foreground/70">
        Learners see one question at a time with its own timer. Each section&apos;s minutes are shared among its questions by marks; spare seconds go to the next
        question. Leave Section B and C empty for a one-section paper. The paper&apos;s length becomes the total of the sections.
      </p>
      <form action={setExamSections} className="mt-3 grid gap-3 sm:grid-cols-3">
        <input type="hidden" name="id" value={id} />
        <label className="text-sm">
          Section A minutes (starts at the first question)
          <input name="min_A" type="number" min={1} max={600} defaultValue={get("A")?.minutes ?? duration} className={fieldClasses} />
        </label>
        {(["B", "C"] as const).map((n) => (
          <div key={n} className="grid grid-cols-2 gap-2">
            <label className="text-sm">
              Section {n} starts at question no.
              <input name={`from_${n}`} inputMode="numeric" defaultValue={get(n)?.from ?? ""} className={fieldClasses} />
            </label>
            <label className="text-sm">
              Section {n} minutes
              <input name={`min_${n}`} type="number" min={1} max={600} defaultValue={get(n)?.minutes ?? ""} className={fieldClasses} />
            </label>
          </div>
        ))}
        <button className={`${primaryButtonClasses} self-end`}>Save sections</button>
      </form>
      {plan.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-semibold">Time for each question ({plan.length} questions)</summary>
          <ul className="mt-2 grid grid-cols-2 gap-1 sm:grid-cols-4">
            {plan.map((p) => (
              <li key={p.id}>
                {labelOf.get(p.id)} · {secs.length > 1 ? `${p.section} · ` : ""}
                {sec(p.allotMs)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
