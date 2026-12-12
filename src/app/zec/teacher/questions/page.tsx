import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/server/zec/core";
import { allowedSubjects, requireTeacher } from "@/server/zec/teacher";
import { PostQuestionForm } from "@/features/zec/PostQuestionForm";
import { removeMyQuestion } from "@/features/zec/fixActions";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "Post questions to the bank" };
export const dynamic = "force-dynamic";

// Teachers post single questions straight to the ZEC question bank (owner, 12 Dec 2026).
// ZIVA checks them and picks them for examinations; learners never see a question before its examination.
export default async function TeacherQuestions() {
  const me = await requireTeacher();
  const s = db();
  const [subjects, { data: classes }, { data: mine }] = await Promise.all([
    allowedSubjects(me.id),
    s.from("zec_classes").select("id, name").eq("is_active", true).order("sort"),
    s
      .from("zec_questions")
      .select("id, qtype, prompt, marks, review_status, created_at, zec_subjects(name), zec_classes(name)")
      .eq("posted_by", me.id)
      .eq("is_archived", false)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  const ids = (mine ?? []).map((q) => q.id);
  const { data: used } = ids.length ? await s.from("zec_exam_questions").select("source_question_id").in("source_question_id", ids) : { data: [] };
  const inExam = new Set((used ?? []).map((u) => u.source_question_id));
  const blocked = me.status !== "approved" ? "Your account is deactivated, so you cannot post questions." : !subjects.length ? "No subjects have been given to you yet." : null;

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">Post questions to the bank</h1>
      <p className="text-sm text-foreground/75">
        Type one question at a time. It goes straight to the ZEC question bank. ZIVA checks it and puts it in an examination on its date. Learners never see it before then.
      </p>
      {blocked ? (
        <Card>
          <p>{blocked}</p>
        </Card>
      ) : (
        <Card title="New question">
          <PostQuestionForm subjects={subjects} classes={classes ?? []} />
        </Card>
      )}
      <Card title={`My posted questions (${(mine ?? []).length})`}>
        {(mine ?? []).length === 0 ? (
          <p className="text-sm text-foreground/60">None yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {(mine ?? []).map((q) => {
              const used = inExam.has(q.id);
              const status = used ? "✓ In an examination" : q.review_status === "approved" ? "✓ Approved" : "Waiting for ZIVA";
              return (
                <li key={q.id} className="rounded-xl border border-black/10 p-3 text-sm dark:border-white/10">
                  <p className="line-clamp-3">{q.prompt}</p>
                  <p className="mt-1 text-xs text-foreground/60">
                    {(q.zec_subjects as unknown as { name: string }).name} · {(q.zec_classes as unknown as { name: string }).name} · {q.marks} mark{Number(q.marks) === 1 ? "" : "s"} ·{" "}
                    <strong className={used || q.review_status === "approved" ? "text-green-700" : "text-amber-700"}>{status}</strong>
                  </p>
                  {!used && q.review_status === "draft" && (
                    <form action={removeMyQuestion} className="mt-1">
                      <input type="hidden" name="id" value={q.id} />
                      <button className="text-xs underline">Remove</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Link href="/zec/teacher/home" className="text-center text-sm underline">
        Back to my dashboard
      </Link>
    </div>
  );
}
