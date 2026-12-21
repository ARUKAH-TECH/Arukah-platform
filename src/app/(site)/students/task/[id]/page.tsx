import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentPerson, db, niceDate } from "@/server/portal/core";
import type { Question } from "@/server/portal/data";
import { TaskForm } from "@/features/portal/TaskForm";
import { TopBar } from "@/features/portal/TopBar";

export const dynamic = "force-dynamic";
export const metadata = { title: "Online task" };

export default async function TaskPage({ params }: PageProps<"/students/task/[id]">) {
  const { id } = await params;
  const person = await currentPerson();
  if (!person) redirect("/students");
  if (person.kind !== "student") redirect("/students/home");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const student = person.student;
  const { data: task } = await db().from("sp_tasks").select("id, title, subject, instructions, questions, target, class_level, student_id, due_on, published").eq("id", id).maybeSingle();
  const forMe =
    task &&
    task.published &&
    (task.target === "all" || (task.target === "class" && task.class_level === student.class_level) || (task.target === "student" && task.student_id === student.id));
  if (!task || !forMe) notFound();
  const { data: answer } = await db().from("sp_task_answers").select("score, out_of, status, teacher_comment").eq("task_id", id).eq("student_id", student.id).maybeSingle();
  // Only the question text and choices go to the phone, never the correct answers.
  const questions = ((task.questions ?? []) as Question[]).map((q) => ({ q: q.q, kind: q.kind, options: q.options ?? [], marks: q.marks > 0 ? q.marks : 1 }));

  return (
    <section className="px-4 py-6">
      <div className="mx-auto flex max-w-2xl flex-col gap-5">
        <TopBar name={student.full_name} back={{ href: "/students/home#tasks", label: "My portal" }} />
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#b08a2e]">{task.subject || "Online task"}</p>
          <h1 className="font-classic mt-1 text-3xl font-semibold text-[#0d2a5c]">{task.title}</h1>
          {task.due_on && <p className="mt-1 text-sm text-[#6b5e4c]">Due {niceDate(task.due_on)}</p>}
          {task.instructions && <p className="mt-3 whitespace-pre-line rounded-2xl bg-white p-4 text-sm leading-6">{task.instructions}</p>}
        </div>
        {answer ? (
          <div className="rounded-3xl border border-[#e6d9b8] bg-white p-6 text-center">
            <p className="font-semibold text-[#0d2a5c]">You have handed in this task.</p>
            <p className="mt-2 text-2xl font-bold">
              {Number(answer.score)}/{Number(answer.out_of)}
            </p>
            <p className="mt-1 text-sm text-[#6b5e4c]">{answer.status === "marked" ? "Marked" : "Waiting for your teacher to mark the written answers."}</p>
            {answer.teacher_comment && <p className="mt-3 italic">“{answer.teacher_comment}”</p>}
            <Link href="/students/home#tasks" className="mt-4 inline-block text-sm font-semibold text-[#0d2a5c] underline">
              Back to my portal
            </Link>
          </div>
        ) : (
          <TaskForm taskId={task.id} questions={questions} />
        )}
      </div>
    </section>
  );
}
