import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/server/zec/core";
import { allowedSubjects, requireTeacher } from "@/server/zec/teacher";
import { SubmissionForm, type SubmissionDraft } from "@/features/zec/TeacherForms";
import { toLocalField } from "@/features/zec/submissionStatus";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "Submit an examination" };
export const dynamic = "force-dynamic";

export default async function SubmitExam({ searchParams }: PageProps<"/zec/teacher/submit">) {
  const me = await requireTeacher();
  const sp = await searchParams;
  const s = db();
  const [subjects, { data: classes }] = await Promise.all([allowedSubjects(me.id), s.from("zec_classes").select("id, name").eq("is_active", true).order("sort")]);
  let draft: SubmissionDraft | undefined;
  const id = typeof sp.id === "string" && /^[0-9a-f-]{36}$/.test(sp.id) ? sp.id : null;
  if (id) {
    const { data } = await s
      .from("zec_submissions")
      .select("id, teacher_id, status, subject_id, class_id, title, instructions, preferred_start, preferred_duration, catchup_days, question_paper_id, scheme_paper_id, scheme_in_paper, rights_confirmed, admin_comment")
      .eq("id", id)
      .maybeSingle();
    if (!data || data.teacher_id !== me.id) notFound();
    if (!["draft", "rejected_no_scheme", "returned"].includes(data.status)) {
      return (
        <Card>
          <p>This submission is with the administrator and cannot be changed now.</p>
          <Link href={`/zec/teacher/submissions/${id}`} className="mt-3 inline-block underline">
            Back to the submission
          </Link>
        </Card>
      );
    }
    draft = {
      id: data.id,
      subject_id: data.subject_id,
      class_id: data.class_id,
      title: data.title,
      instructions: data.instructions,
      start: toLocalField(data.preferred_start),
      duration: data.preferred_duration,
      catchup: data.catchup_days ?? 0,
      hasQ: Boolean(data.question_paper_id),
      hasS: Boolean(data.scheme_paper_id),
      rights: data.rights_confirmed,
      inPaper: data.scheme_in_paper,
    };
  }
  const blocked = me.status !== "approved" ? "Your account is deactivated, so you cannot submit examinations." : !subjects.length ? "No subjects have been assigned to you yet." : null;
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">{draft ? "Edit and submit" : "Submit an examination"}</h1>
      {blocked ? (
        <Card>
          <p>{blocked}</p>
        </Card>
      ) : (
        <Card>
          <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm leading-6 text-foreground/80">
            <li>Fill in the details and upload the question paper and the marking scheme (PDF or Word: .pdf, .docx or .doc).</li>
            <li>The system checks the timetable. If your time clashes with another examination for the same class, it chooses another time.</li>
            <li>The administrator checks your paper and scheme, then approves it, returns it for correction, or rejects it.</li>
          </ol>
          <SubmissionForm subjects={subjects} classes={classes ?? []} draft={draft} problem={typeof sp.problem === "string" ? sp.problem.slice(0, 300) : undefined} />
        </Card>
      )}
      <Link href="/zec/teacher/home" className="text-center text-sm underline">
        Back to my dashboard
      </Link>
    </div>
  );
}
