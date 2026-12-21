import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth";
import { AdminShell } from "@/features/admin/AdminShell";
import { db, niceDate } from "@/server/portal/core";
import type { Question } from "@/server/portal/data";
import { field } from "@/features/portal/styles";
import { markAnswer, setTaskPublished } from "@/features/portal/adminActions";

export const metadata: Metadata = { title: "Task" };
export const dynamic = "force-dynamic";

type Answer = { id: string; student_id: string; answers: { given: string; correct: boolean | null; awarded: number }[]; score: number; out_of: number; status: string; teacher_comment: string; submitted_at: string };

export default async function AdminTaskPage({ params }: PageProps<"/admin/students/tasks/[id]">) {
  const admin = await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: task } = await db().from("sp_tasks").select("id, title, subject, instructions, questions, due_on, published").eq("id", id).maybeSingle();
  if (!task) notFound();
  const questions = (task.questions ?? []) as Question[];
  const { data: rows } = await db().from("sp_task_answers").select("id, student_id, answers, score, out_of, status, teacher_comment, submitted_at").eq("task_id", id).order("submitted_at", { ascending: false });
  const answers = (rows ?? []) as Answer[];
  const { data: students } = answers.length ? await db().from("sp_students").select("id, full_name").in("id", answers.map((a) => a.student_id)) : { data: [] };
  const nameOf = new Map((students ?? []).map((s) => [s.id, s.full_name]));

  return (
    <AdminShell email={admin.email}>
      <Link href="/admin/students/tasks" className="text-sm font-semibold underline">
        ← Online tasks
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{task.title}</h1>
      <p className="text-sm text-foreground/60">{[task.subject, task.due_on ? `due ${niceDate(task.due_on)}` : "", task.published ? "Visible to learners" : "Hidden"].filter(Boolean).join(" · ")}</p>
      <form action={setTaskPublished} className="mt-2">
        <input type="hidden" name="id" value={task.id} />
        <input type="hidden" name="published" value={task.published ? "false" : "true"} />
        <button className="rounded-full border border-black/20 px-3 py-1.5 text-xs font-semibold">{task.published ? "Hide from learners" : "Show to learners"}</button>
      </form>

      <details className="mt-4 rounded-2xl border border-black/10 bg-white p-4 text-sm dark:border-white/10 dark:bg-zinc-900">
        <summary className="cursor-pointer font-semibold">Questions and answers ({questions.length})</summary>
        <ol className="mt-3 flex list-decimal flex-col gap-3 pl-5">
          {questions.map((q, i) => (
            <li key={i}>
              <p className="whitespace-pre-line">
                {q.q} <span className="text-xs text-foreground/60">({q.marks} mark{q.marks === 1 ? "" : "s"})</span>
              </p>
              {q.kind === "choice" && (
                <ul className="mt-1 text-xs">
                  {q.options.map((o, j) => (
                    <li key={j} className={o === q.answer ? "font-bold text-emerald-700" : ""}>
                      {String.fromCharCode(65 + j)}. {o} {o === q.answer && "✓"}
                    </li>
                  ))}
                </ul>
              )}
              {q.kind === "short" && <p className="text-xs text-emerald-700">Answer: {q.answer.split("|").join(" or ")}</p>}
              {q.kind === "written" && <p className="text-xs text-amber-700">Written: you mark it</p>}
            </li>
          ))}
        </ol>
      </details>

      <h2 className="mt-6 text-lg font-semibold">Handed in ({answers.length})</h2>
      <ul className="mt-3 flex flex-col gap-3">
        {answers.length === 0 && <li className="text-sm text-foreground/60">Nobody has handed in yet.</li>}
        {answers.map((a) => (
          <li key={a.id} className="rounded-2xl border border-black/10 bg-white p-4 text-sm dark:border-white/10 dark:bg-zinc-900">
            <div className="flex justify-between gap-2">
              <b>{nameOf.get(a.student_id) ?? "Learner"}</b>
              <span className={a.status === "marked" ? "font-bold text-emerald-700" : "font-bold text-amber-700"}>
                {Number(a.score)}/{Number(a.out_of)} · {a.status === "marked" ? "Marked" : "To mark"}
              </span>
            </div>
            <form action={markAnswer} className="mt-3 flex flex-col gap-3">
              <input type="hidden" name="answer_id" value={a.id} />
              <input type="hidden" name="task_id" value={task.id} />
              {questions.map((q, i) => {
                const ans = a.answers[i];
                return (
                  <div key={i} className="rounded-xl bg-black/[0.03] p-3 dark:bg-white/5">
                    <p className="text-xs text-foreground/60">Q{i + 1}. {q.q.slice(0, 120)}</p>
                    <p className="mt-1 whitespace-pre-line">{ans?.given || <i className="text-foreground/50">No answer</i>}</p>
                    {q.kind === "written" ? (
                      <label className="mt-2 flex items-center gap-2 text-xs">
                        Mark (out of {q.marks}):
                        <input name={`mark_${i}`} defaultValue={ans?.awarded ?? 0} inputMode="decimal" className={`${field} w-20`} />
                      </label>
                    ) : (
                      <p className={`mt-1 text-xs font-semibold ${ans?.correct ? "text-emerald-700" : "text-red-700"}`}>{ans?.correct ? `✓ Correct (${ans.awarded})` : "✗ Not correct (0)"}</p>
                    )}
                  </div>
                );
              })}
              <input name="comment" defaultValue={a.teacher_comment} maxLength={500} placeholder="Comment for the learner (optional)" className={field} />
              <div>
                <button className="rounded-full bg-[#0d2a5c] px-4 py-2 text-sm font-bold text-white">{a.status === "marked" ? "Update marks" : "Save marks"}</button>
              </div>
            </form>
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
