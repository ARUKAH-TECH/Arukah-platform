import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/server/zec/core";
import { requireTeacher } from "@/server/zec/teacher";
import { respondToTime, withdrawDraft } from "@/features/zec/teacherActions";
import { OwnFile } from "@/features/zec/TeacherForms";
import { SubmissionFixes } from "@/features/zec/SubmissionFixes";
import { ghanaShow, subStatus } from "@/features/zec/submissionStatus";
import { Card } from "../../../Card";

export const metadata: Metadata = { title: "My submission" };
export const dynamic = "force-dynamic";

export default async function TeacherSubmission({ params, searchParams }: PageProps<"/zec/teacher/submissions/[id]">) {
  const me = await requireTeacher();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const s = db();
  const { data } = await s
    .from("zec_submissions")
    .select(
      "id, ref_no, teacher_id, title, instructions, status, admin_comment, preferred_start, preferred_duration, proposed_start, proposed_reason, teacher_response, official_duration, duration_note, question_paper_id, scheme_paper_id, submitted_at, exam_id, zec_subjects(name), zec_classes(name), zec_exams!zec_submissions_exam_id_fkey(status, opens_at, closes_at, catchup_days, duration_min, results_status)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!data || data.teacher_id !== me.id) notFound();
  const exam = data.zec_exams as unknown as { status: string; opens_at: string; closes_at: string; catchup_days: number | null; duration_min: number; results_status: string } | null;
  const st = subStatus(data.status, exam?.status);
  const [{ data: events }, { data: fixes }, { data: qs }] = await Promise.all([
    s.from("zec_submission_events").select("id, actor, action, comment, at").eq("submission_id", id).order("at"),
    s.from("zec_submission_fixes").select("id, label, kind, applied_at, note, created_at").eq("submission_id", id).order("created_at", { ascending: false }).limit(60),
    s.from("zec_questions").select("label, qtype, prompt, image_path, marking_points, answer, is_drawing").eq("submission_id", id).eq("is_archived", false).order("sort"),
  ]);
  // Questions that seem to need a picture, or have no answer yet (once ZIVA has read the paper).
  const needPic = (qs ?? []).filter((q) => !q.image_path && /\b(diagram|figure|fig\.|picture|map|graph|chart|shown|illustrat|label(?:led)?\s+[A-Z])/i.test(q.prompt ?? "")).map((q) => q.label);
  const needAns = (qs ?? []).filter((q) => q.qtype !== "heading" && !q.is_drawing && !q.marking_points && !q.answer).map((q) => q.label);
  const canFix = data.status !== "withdrawn" && me.status === "approved" && !["closed", "cancelled"].includes(exam?.status ?? "");
  const editable = ["draft", "rejected_no_scheme", "returned"].includes(data.status) && me.status === "approved";
  const moved = data.proposed_start && data.preferred_start && data.proposed_start !== data.preferred_start && ["pending_review", "resubmitted"].includes(data.status);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{data.title}</h1>
        <p className="text-sm text-foreground/70">
          {(data.zec_subjects as unknown as { name: string }).name} · {(data.zec_classes as unknown as { name: string }).name} · {data.ref_no}
        </p>
        <span className={`mt-2 inline-block rounded-full px-3 py-1 text-sm font-semibold ${st.tone}`}>{st.label}</span>
      </div>
      {sp.saved && <p className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-900">Draft saved.</p>}

      {data.status === "rejected_no_scheme" && (
        <Card>
          <p className="font-semibold text-amber-900">A marking scheme is compulsory.</p>
          <p className="mt-1 text-sm">Your question paper is kept. Upload the marking scheme and submit again for review.</p>
        </Card>
      )}
      {data.admin_comment && (
        <Card title="Administrator's comments">
          <p className="whitespace-pre-line">{data.admin_comment}</p>
        </Card>
      )}

      {moved && (
        <Card title="New time proposed by the timetable checker">
          <p className="text-sm">{data.proposed_reason}</p>
          <p className="mt-2 text-sm">
            You asked for: <strong>{ghanaShow(data.preferred_start)}</strong>
            <br />
            New time: <strong>{ghanaShow(data.proposed_start)}</strong>
          </p>
          <p className="mt-2 text-xs text-foreground/70">
            Your answer is recorded. After approval the examination is set at the system&apos;s time either way; the administrator keeps the final timetable.
          </p>
          {data.teacher_response ? (
            <p className="mt-2 text-sm font-semibold">You {data.teacher_response} the new time.</p>
          ) : (
            <div className="mt-3 flex gap-2">
              <form action={respondToTime}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="answer" value="accepted" />
                <button className="rounded-full bg-[#0b3d91] px-5 py-2 font-semibold text-white">Accept</button>
              </form>
              <form action={respondToTime}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="answer" value="rejected" />
                <button className="rounded-full border border-black/20 px-5 py-2 font-semibold dark:border-white/20">Reject</button>
              </form>
            </div>
          )}
        </Card>
      )}

      <Card title="Details">
        <dl className="grid grid-cols-[9rem_1fr] gap-2 text-sm">
          <dt className="font-semibold">Preferred time</dt>
          <dd>{ghanaShow(data.preferred_start)}</dd>
          <dt className="font-semibold">Preferred length</dt>
          <dd>{data.preferred_duration ? `${data.preferred_duration} minutes` : "—"}</dd>
          {exam && (
            <>
              <dt className="font-semibold">Official time</dt>
              <dd>
                {ghanaShow(exam.opens_at)} (learners may begin until {ghanaShow(exam.closes_at)}
                {exam.catchup_days ? `; learners who missed it can catch up until ${ghanaShow(new Date(Date.parse(exam.closes_at) + exam.catchup_days * 86_400_000).toISOString())}` : ""})
              </dd>
              <dt className="font-semibold">Official length</dt>
              <dd>{exam.duration_min} minutes</dd>
            </>
          )}
        </dl>
        {data.duration_note && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">{data.duration_note}</p>}
        {data.instructions && <p className="mt-3 whitespace-pre-line text-sm">{data.instructions}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {data.question_paper_id && <OwnFile id={id} which="questions" label="📄 My question paper" />}
          {data.scheme_paper_id && <OwnFile id={id} which="scheme" label="📄 My marking scheme" />}
        </div>
      </Card>

      {editable && (
        <Link href={`/zec/teacher/submit?id=${id}`} className="inline-flex w-full items-center justify-center rounded-full bg-[#0b3d91] px-5 py-3 font-semibold text-white">
          {data.status === "draft" ? "Continue editing" : "Correct and resubmit"}
        </Link>
      )}
      {data.status === "draft" && !data.submitted_at && (
        <form action={withdrawDraft}>
          <input type="hidden" name="id" value={id} />
          <button className="w-full text-sm text-red-700 underline">Delete this draft</button>
        </form>
      )}
      {exam?.results_status === "released" && data.exam_id && (
        <Link href={`/zec/teacher/results/${data.exam_id}`} className="inline-flex w-full items-center justify-center rounded-full border border-[#0b3d91] px-5 py-3 font-semibold text-[#0b3d91] dark:text-white">
          See the results
        </Link>
      )}

      {canFix && (
        <Card title="🖼️ Add or replace a picture, or a missing answer">
          <p className="mb-3 text-sm text-foreground/75">
            A picture in your paper is unclear or did not show? Or an answer was left out of your marking scheme? You do not need to change your file: send the picture (you can crop it) or the
            answer here with its question number. ZIVA places it on that exact question, replacing the unclear picture. This works while your paper is waiting for review too.
          </p>
          {(needPic.length > 0 || needAns.length > 0) && (
            <div className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
              {needPic.length > 0 && <p>Questions that may need a picture: <strong>{needPic.join(", ")}</strong></p>}
              {needAns.length > 0 && <p>Questions with no answer yet: <strong>{needAns.join(", ")}</strong></p>}
            </div>
          )}
          <SubmissionFixes submissionId={id} />
          {(fixes ?? []).length > 0 && (
            <ul className="mt-4 flex flex-col gap-1 border-t border-black/10 pt-3 text-xs dark:border-white/10">
              {(fixes ?? []).map((f) => (
                <li key={f.id}>
                  {f.kind === "image" ? "Picture" : "Answer"} for <strong>{f.label}</strong>:{" "}
                  {f.applied_at ? <span className="text-green-700">✓ placed on question {f.label}</span> : <span className="text-amber-700">waiting</span>}
                  {f.note && <span className="text-foreground/60"> · {f.note}</span>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card title="History">
        <ol className="flex flex-col gap-2 text-sm">
          {(events ?? []).map((e) => (
            <li key={e.id}>
              <span className="text-foreground/60">{ghanaShow(e.at)}</span> · <strong>{e.actor === "admin" ? "Administrator" : e.actor === "system" ? "System" : "You"}</strong>: {e.action}
              {e.comment && <span className="block whitespace-pre-line pl-3 text-foreground/80">“{e.comment}”</span>}
            </li>
          ))}
        </ol>
      </Card>
      <Link href="/zec/teacher/home" className="text-center text-sm underline">
        Back to my dashboard
      </Link>
    </div>
  );
}
