import { inCatchup, lastStart } from "@/features/zec/catchup";
import { classAccess, noClass } from "@/server/zec/classView";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db, requireLearner } from "@/server/zec/core";
import { examPlan, roomState } from "@/server/zec/attempt";
import { startExam } from "@/features/zec/examRoomActions";
import { ExamRoom, type RoomQuestion } from "@/features/zec/ExamRoom";
import { ScreenGuard } from "@/features/zec/ScreenGuard";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "Examination" };
export const dynamic = "force-dynamic";

export default async function ExamPage({ params, searchParams }: PageProps<"/zec/exam/[id]">) {
  const me = await requireLearner();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const s = db();
  const { data: exam } = await s
    .from("zec_exams")
    .select("id, title, class_id, is_trial, status, opens_at, closes_at, catchup_days, duration_min, instructions, zec_subjects(name), zec_categories(name)")
    .eq("id", id)
    .maybeSingle();
  // JHS 1 writes only JHS 1 papers; JHS 2 also JHS 1; candidates all three. Only JHS 1 sees the class.
  const access = await classAccess(me.class_id);
  if (!exam || !["published", "closed"].includes(exam.status) || !access.allowed.includes(exam.class_id) || (exam.is_trial && exam.class_id !== me.class_id)) notFound();
  if (!access.showClass) {
    exam.title = noClass(exam.title);
    exam.instructions = exam.instructions ? noClass(exam.instructions) : exam.instructions;
  }
  const subj = (exam.zec_subjects as unknown as { name: string }).name;
  const { data: attempt } = await s.from("zec_attempts").select("id, status").eq("exam_id", id).eq("learner_id", me.id).maybeSingle();

  if (attempt && attempt.status !== "in_progress") redirect(`/zec/results/${id}`);

  if (!attempt) {
    const now = Date.now();
    const open = exam.status === "published" && Date.parse(exam.opens_at) <= now && lastStart(exam) > now;
    const { count: drawing } = await s.from("zec_exam_questions").select("id", { count: "exact", head: true }).eq("exam_id", id).eq("is_drawing", true);
    return (
      <div className="flex flex-col gap-5">
        <h1 className="text-2xl font-bold tracking-tight">{exam.title}</h1>
        <p className="text-sm text-foreground/70">
          {subj} · {(exam.zec_categories as unknown as { name: string }).name} · {exam.duration_min} minutes
        </p>
        {inCatchup(exam) && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Catch-up time: you missed the set time, but you can still write this examination until{" "}
            <strong>{new Date(lastStart(exam)).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour12: true, hour: "numeric", minute: "2-digit", timeZone: "Africa/Accra" })}</strong>.
          </p>
        )}
        {sp.problem && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{String(sp.problem)}</p>}
        <Card title="Instructions">
          {exam.instructions && <p className="mb-4 whitespace-pre-line leading-7">{exam.instructions}</p>}
          <ul className="list-disc space-y-2 pl-5 text-sm leading-6">
            <li>
              You have <strong>{exam.duration_min} minutes</strong> from the moment you press Start. The clock is kept by ZIVA&apos;s server.
            </li>
            <li>Questions come <strong>one at a time</strong>. Each question has its own time, but no clock is shown: when a question&apos;s time ends, the next one appears by itself. Each section&apos;s time is shared by marks. Tap your answer and the next question appears (written answers: tap Next). After the last question you see all your answers and the time left: answer any you left and change any answer while the total time is not up. You can also tap a number at the top (green = answered, red = skipped) to go back to it. Unused seconds are not added to the next question; they stay in your total time.</li>
            <li>After the last question you can view all your answers, answer any you skipped with the time left, then submit. Your answers are saved as you type or choose.</li>
            <li>When the time ends, your saved answers are submitted automatically.</li>
            <li>If your internet drops, the questions are hidden and the clock pauses for up to 10 minutes in total. Answers you already saved are kept.</li>
            <li>Leaving this page is recorded. Stay on the examination until you finish.</li>
            <li>Screenshots, copying and printing are not allowed. Your ZEC ID is printed across the questions, so any picture taken of them shows whose it is. Pressing a computer screenshot key is recorded.</li>
            <li>You can write this examination only once.</li>
            {(drawing ?? 0) > 0 && <li>Drawing questions are answered in your exercise book or on drawing paper and shown to your teacher. They are not part of this score.</li>}
          </ul>
        </Card>
        {open ? (
          <form action={startExam} className="flex flex-col gap-4">
            <input type="hidden" name="exam" value={id} />
            <label className="flex items-start gap-3 rounded-xl border border-black/15 bg-white p-4 text-sm dark:border-white/15 dark:bg-zinc-900">
              <input type="checkbox" name="read" value="yes" required className="mt-0.5 h-5 w-5" />
              <span>I have read and understood the instructions.</span>
            </label>
            {sp.confirm && <p className="text-sm text-red-700">Tick the box to confirm you have read the instructions.</p>}
            <button className="rounded-full bg-[#0b3d91] px-6 py-3 text-base font-semibold text-white">Start the examination</button>
          </form>
        ) : (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">This examination is not open now.</p>
        )}
        <Link href="/zec/home" className="text-center text-sm underline">
          Back to my dashboard
        </Link>
      </div>
    );
  }

  const clock = await roomState({ id: attempt.id, exam_id: id });
  if (clock.status !== "in_progress") redirect(`/zec/results/${id}`);
  const { plan } = await examPlan(id);
  const [{ data: qs }, { data: answers }] = await Promise.all([
    s.from("zec_exam_questions").select("id, parent_eq_id, label, qtype, prompt, options, marks, is_drawing, image_path").eq("exam_id", id).order("sort"),
    s.from("zec_answers").select("question_id, answer_text, choice, flagged").eq("attempt_id", attempt.id),
  ]);
  const expiry = Math.ceil(clock.remaining / 1000) + 1800;
  // Picture links are made all at once. Answer keys and marking points are never sent to the learner's phone.
  const questions: RoomQuestion[] = await Promise.all(
    (qs ?? []).map(async (q) => {
      const image = q.image_path ? ((await s.storage.from("zec-files").createSignedUrl(q.image_path, expiry)).data?.signedUrl ?? null) : null;
      return { id: q.id, parent: q.parent_eq_id, label: q.label, qtype: q.qtype, prompt: q.prompt, options: (q.options as string[]) ?? [], marks: Number(q.marks), drawing: q.is_drawing, image };
    }),
  );
  return (
    <ScreenGuard label={me.ziva_id ?? "ZEC"} attemptId={attempt.id}>
    <ExamRoom
      attemptId={attempt.id}
      examId={id}
      title={exam.title}
      subject={subj}
      instructions={exam.instructions}
      remaining={clock.remaining}
      plan={plan.map((p) => ({ id: p.id, section: p.section, allot: p.allotMs }))}
      index={clock.index}
      qLeft={clock.left}
      questions={questions}
      saved={(answers ?? []).map((a) => ({ id: a.question_id, text: a.answer_text, choice: a.choice, flagged: a.flagged }))}
    />
    </ScreenGuard>
  );
}
