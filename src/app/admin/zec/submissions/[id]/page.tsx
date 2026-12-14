import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { ActionForm } from "@/features/zec/ActionForm";
import { PdfImport } from "@/features/zec/PdfImport";
import { PhotoQuestionsReader } from "@/features/zec/PhotoQuestionsReader";
import { SimpleReview } from "@/features/zec/SimpleReview";
import { ChatGptCheck } from "@/features/zec/ChatGptCheck";
import { aiQueue, aiTurn } from "@/server/zec/aiCheck";
import type { DraftQuestion } from "@/features/zec/bankActions";
import { approveSubmission, placeTeacherFixes, returnSubmission } from "@/features/zec/teacherAdminActions";
import { ghanaShow, subStatus } from "@/features/zec/submissionStatus";
import { ReviewForm } from "@/features/zec/ReviewForm";
import { decideMatch, saveDirectorReview, setDirectorView } from "@/features/zec/reviewActions";
import { RECOMMEND, band, criticalLabel } from "@/features/zec/rubric";
import { officialMinutes, recommendedMinutes, zecSettings } from "@/server/zec/schedule";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { ZecNav, box } from "../../ZecNav";

export const metadata: Metadata = { title: "ZEC teacher submission" };
export const dynamic = "force-dynamic";

const TYPE: Record<string, string> = { mcq: "Choice", tf: "True/false", gap: "Gap", short: "Short", essay: "Long", practical: "Practical", heading: "Heading" };

type Q = { label: string | null; qtype: string; prompt: string; options: unknown; marks: number; answer: string | null; marking_points: string | null };

/** The request pasted into ChatGPT. No teacher or learner details are included. */
function chatPrompt(p: { subject: string; cls: string; title: string; instructions: string; questions: Q[] }) {
  const head = [
    `Please check this examination paper for Ghana JHS learners (GES curriculum).`,
    `Subject: ${p.subject}. Class: ${p.cls}. Title: ${p.title}.`,
    p.instructions ? `Instructions to candidates: ${p.instructions}` : "",
    ``,
    `Check every question and the marking scheme, then tell me:`,
    `1. Questions with mistakes (wrong facts, spelling, unclear wording, missing options).`,
    `2. Answers in the marking scheme that are wrong or missing.`,
    `3. Questions outside the JHS curriculum, or too hard or too easy for this class.`,
    `4. Marks that look wrong.`,
    `Give the question number and a short correction for each problem. Keep it short.`,
    `End with one line: RECOMMEND: APPROVE, FIX FIRST or REJECT.`,
    ``,
  ];
  if (!p.questions.length) return [...head, `The question paper and the marking scheme are in the attached file(s).`].filter((x, i) => x || i > 2).join("\n");
  const body = p.questions.map((q) => {
    if (q.qtype === "heading") return `\n${q.prompt}`;
    const opts = Array.isArray(q.options) && q.options.length ? "\n" + (q.options as string[]).map((o, i) => `   ${String.fromCharCode(65 + i)}. ${o}`).join("\n") : "";
    const ans = q.answer || q.marking_points ? `\n   Marking scheme: ${[q.answer, q.marking_points].filter(Boolean).join(" — ")}` : "\n   Marking scheme: (none given)";
    return `${q.label || "?"}. ${q.prompt} [${Number(q.marks)} mark${Number(q.marks) === 1 ? "" : "s"}]${opts}${ans}`;
  });
  return [...head, `QUESTIONS:`, ...body].join("\n");
}

export default async function ZecSubmission({ params }: PageProps<"/admin/zec/submissions/[id]">) {
  const admin = await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const s = db();
  const { data: sub } = await s
    .from("zec_submissions")
    .select(
      "id, ref_no, title, instructions, status, round, director_view, director_reason, director_view_round, ai_feedback, ai_checked_at, admin_comment, preferred_start, preferred_duration, proposed_start, proposed_reason, teacher_response, teacher_response_at, official_duration, duration_note, rights_confirmed, scheme_in_paper, subject_id, class_id, exam_id, question_paper_id, scheme_paper_id, zec_teachers(full_name, school, email), zec_subjects(name), zec_classes(name), zec_exams!zec_submissions_exam_id_fkey(status), qp:zec_papers!zec_submissions_question_paper_id_fkey(id, storage_path), sp:zec_papers!zec_submissions_scheme_paper_id_fkey(id, storage_path)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!sub) notFound();
  const { data: labelRows } = await db().from("zec_questions").select("label").eq("submission_id", id).eq("is_archived", false);
  const { data: fixes } = await db().from("zec_submission_fixes").select("id, label, kind, applied_at, note, created_at").eq("submission_id", id).order("created_at", { ascending: false }).limit(60);
  const teacher = sub.zec_teachers as unknown as { full_name: string; school: string; email: string } | null;
  const qp = sub.qp as unknown as { id: string; storage_path: string } | null;
  const sp = sub.sp as unknown as { id: string; storage_path: string } | null;
  const link = async (p: { storage_path: string } | null) => (p ? ((await s.storage.from("zec-files").createSignedUrl(p.storage_path, 3600)).data?.signedUrl ?? null) : null);
  const [qpUrl, spUrl] = await Promise.all([link(qp), link(sp)]);

  const [{ data: questions }, { data: events }, { data: categories }, { data: classes }, { data: subjects }, settings] = await Promise.all([
    s
      .from("zec_questions")
      .select("id, parent_id, label, qtype, prompt, options, marks, answer, marking_points, image_path, is_drawing, is_archived")
      .eq("submission_id", id)
      .order("sort"),
    s.from("zec_submission_events").select("id, actor, action, comment, at").eq("submission_id", id).order("at"),
    s.from("zec_categories").select("id, name").eq("is_active", true).order("sort"),
    s.from("zec_classes").select("id, name").eq("is_active", true).order("sort"),
    s.from("zec_subjects").select("id, name").eq("status", "active").order("name"),
    zecSettings(),
  ]);
  const liveIds = (questions ?? []).filter((q) => !q.is_archived).map((q) => q.id);
  const [{ data: revs }, { data: matches }] = await Promise.all([
    s
      .from("zec_reviews")
      .select("id, round, kind, total, critical, observations, recommendation, scores, updated_at, zec_teachers(full_name, teacher_no)")
      .eq("submission_id", id)
      .order("round", { ascending: false })
      .order("updated_at"),
    liveIds.length
      ? s
          .from("zec_question_matches")
          .select("id, question_id, score, status, note, q:zec_questions!zec_question_matches_question_id_fkey(label, prompt), o:zec_questions!zec_question_matches_match_id_fkey(label, prompt, exam_year, submission_id)")
          .in("question_id", liveIds)
          .order("score", { ascending: false })
      : Promise.resolve({ data: [] as never[] }),
  ]);
  type Rv = { id: string; round: number; kind: string; total: number; critical: string[]; observations: string; recommendation: string; scores: Record<string, number>; updated_at: string; zec_teachers: { full_name: string; teacher_no: string | null } | null };
  const reviews = (revs ?? []) as unknown as Rv[];
  const thisRound = reviews.filter((r) => r.round === sub.round);
  const directorRev = thisRound.find((r) => r.kind === "director") ?? null;
  type Mt = { id: string; question_id: string; score: number; status: string; note: string; q: { label: string | null; prompt: string } | null; o: { label: string | null; prompt: string; exam_year: number | null; submission_id: string | null } | null };
  const flagged = (matches ?? []) as unknown as Mt[];
  const queue = await aiQueue();
  const turn = aiTurn(queue, id);
  const live = (questions ?? []).filter((q) => !q.is_archived);
  const rec = recommendedMinutes(live as { qtype: string; marks: number; is_drawing: boolean }[], settings.rates);
  const len = officialMinutes(sub.preferred_duration, rec);
  const totalMarks = live.filter((q) => q.qtype !== "heading" && !q.is_drawing).reduce((n, q) => n + Number(q.marks), 0);
  const reviewable = ["pending_review", "resubmitted"].includes(sub.status);
  const st = subStatus(sub.status, (sub.zec_exams as unknown as { status: string } | null)?.status);
  const bankBase = `/admin/zec/bank?class=${sub.class_id}&subject=${sub.subject_id}`;

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">{sub.title}</h1>
      <ZecNav active="submissions" />
      <section className={`${box} mt-6 text-sm`}>
        <p>
          <span className={`rounded-full px-2 py-0.5 font-semibold ${st.tone}`}>{st.label}</span> · {sub.ref_no}
        </p>
        <dl className="mt-3 grid grid-cols-[9rem_1fr] gap-1.5">
          <dt className="font-semibold">Teacher</dt>
          <dd>
            {teacher ? `${teacher.full_name}, ${teacher.school} (${teacher.email})` : "(removed)"} <span className="text-xs text-foreground/60">— never shown to learners</span>
          </dd>
          <dt className="font-semibold">Subject / class</dt>
          <dd>
            {(sub.zec_subjects as unknown as { name: string }).name} · {(sub.zec_classes as unknown as { name: string }).name}
          </dd>
          <dt className="font-semibold">Asked for</dt>
          <dd>
            {ghanaShow(sub.preferred_start)} · {sub.preferred_duration ?? "—"} minutes
          </dd>
          {sub.proposed_start && sub.proposed_start !== sub.preferred_start && (
            <>
              <dt className="font-semibold">System time</dt>
              <dd>
                {ghanaShow(sub.proposed_start)} — {sub.proposed_reason}
                <br />
                Teacher: {sub.teacher_response ? `${sub.teacher_response} (${ghanaShow(sub.teacher_response_at)})` : "no answer yet"}
              </dd>
            </>
          )}
          <dt className="font-semibold">Rights confirmed</dt>
          <dd>{sub.rights_confirmed ? "Yes" : "No"}</dd>
        </dl>
        {sub.instructions && <p className="mt-3 whitespace-pre-line rounded-lg bg-black/5 p-3 dark:bg-white/5">{sub.instructions}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {qpUrl ? (
            <a href={qpUrl} target="_blank" rel="noopener noreferrer" className={secondaryButtonClasses}>
              📄 Open question paper
            </a>
          ) : (
            <span className="text-red-700">No question paper</span>
          )}
          {spUrl ? (
            <a href={spUrl} target="_blank" rel="noopener noreferrer" className={secondaryButtonClasses}>
              📄 Open marking scheme
            </a>
          ) : sub.scheme_in_paper ? (
            <span className="text-green-800">Marking scheme is inside the question paper</span>
          ) : (
            <span className="text-red-700">No marking scheme</span>
          )}
        </div>
      </section>

      {(reviewable || sub.ai_checked_at) && (
        <div className="mt-6">
          <ChatGptCheck
            id={id}
            prompt={chatPrompt({
              subject: (sub.zec_subjects as unknown as { name: string }).name,
              cls: (sub.zec_classes as unknown as { name: string }).name,
              title: sub.title,
              instructions: sub.instructions ?? "",
              questions: live,
            })}
            needsFiles={!live.length}
            feedback={sub.ai_feedback ?? ""}
            checkedAt={sub.ai_checked_at}
            place={turn.place}
            now={turn.now}
            left={queue.left}
            perDay={queue.perDay}
          />
        </div>
      )}

      {["pending_review", "resubmitted", "returned", "draft"].includes(sub.status) && (
        <section className={`${box} mt-6`}>
          <h2 className="font-semibold">📷 Read questions from photos</h2>
          <div className="mt-2">
            <PhotoQuestionsReader submissionId={id} existingLabels={(labelRows ?? []).map((r) => r.label ?? "")} paperUrl={qp?.storage_path?.toLowerCase().endsWith(".pdf") ? qpUrl : null} />
          </div>
        </section>
      )}

      {(fixes ?? []).length > 0 && (
        <section className={`${box} mt-6 text-sm`}>
          <h2 className="font-semibold">🖼️ Pictures and answers sent by the teacher</h2>
          <p className="mt-1 text-foreground/70">Each is placed on the question with the same number when the questions are in the bank (now, or right after you import the paper).</p>
          <ul className="mt-2 flex flex-col gap-1">
            {(fixes ?? []).map((f) => (
              <li key={f.id}>
                {f.kind === "image" ? "Picture" : "Answer"} for <strong>{f.label}</strong>: {f.applied_at ? <span className="text-green-700">✓ placed</span> : <span className="text-amber-700">waiting</span>}
                {f.note && <span className="text-foreground/60"> · {f.note}</span>}
              </li>
            ))}
          </ul>
          {(fixes ?? []).some((f) => !f.applied_at) && (
            <form action={placeTeacherFixes} className="mt-2">
              <input type="hidden" name="id" value={id} />
              <button className={secondaryButtonClasses}>Place waiting ones now</button>
            </form>
          )}
        </section>
      )}

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Quality review (ZEC-EQAS, 100 marks){sub.round > 1 && ` · round ${sub.round} (corrected version)`}</h2>
        {!thisRound.length && <p className="mt-2 text-sm text-foreground/70">No reviewer has evaluated this version yet. You can approve on your own, or score it yourself below.</p>}
        <ul className="mt-3 flex flex-col gap-2 text-sm">
          {thisRound.map((r) => (
            <li key={r.id} className="rounded-lg border border-black/10 p-2 dark:border-white/10">
              <strong>{r.kind === "senior" ? "Senior reviewer (consolidated)" : r.kind === "director" ? "You (Director)" : "Reviewer"}</strong>
              {r.zec_teachers && ` · ${r.zec_teachers.full_name}${r.zec_teachers.teacher_no ? ` (${r.zec_teachers.teacher_no})` : ""}`} ·{" "}
              <span className={`rounded-full px-2 py-0.5 text-xs ${band(r.total).tone}`}>
                {r.total}/100 {band(r.total).label}
              </span>{" "}
              · {RECOMMEND[r.recommendation]}
              {r.critical.length > 0 && <span className="block font-semibold text-red-700">Critical: {r.critical.map(criticalLabel).join(", ")}</span>}
              {r.observations && <span className="block whitespace-pre-line text-foreground/80">{r.observations}</span>}
            </li>
          ))}
        </ul>
        {reviews.some((r) => r.round !== sub.round) && (
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer">Earlier rounds</summary>
            <ul className="mt-2 flex flex-col gap-1">
              {reviews
                .filter((r) => r.round !== sub.round)
                .map((r) => (
                  <li key={r.id}>
                    Round {r.round} · {r.kind} · {r.total}/100 · {RECOMMEND[r.recommendation]}
                    {r.critical.length > 0 && ` · critical: ${r.critical.map(criticalLabel).join(", ")}`}
                  </li>
                ))}
            </ul>
          </details>
        )}
        {reviewable && thisRound.some((r) => r.kind !== "director") && (
          <ActionForm action={setDirectorView} submit="Record my view" className="mt-4 flex flex-col gap-2 border-t border-black/10 pt-3 text-sm dark:border-white/10" buttonClass={`${secondaryButtonClasses} self-start`}>
            <input type="hidden" name="id" value={id} />
            <p className="font-semibold">
              Your view of the reviewers&apos; recommendation
              {sub.director_view && sub.director_view_round === sub.round && (
                <span className="font-normal"> · recorded: {sub.director_view === "agree" ? "you agree" : "you disagree"} — “{sub.director_reason}”</span>
              )}
            </p>
            <div className="flex gap-3">
              <label className="flex items-center gap-1">
                <input type="radio" name="view" value="agree" required /> I agree
              </label>
              <label className="flex items-center gap-1">
                <input type="radio" name="view" value="disagree" /> I disagree
              </label>
            </div>
            <textarea name="reason" rows={2} required placeholder="Your reasons" className={fieldClasses} />
          </ActionForm>
        )}
        {reviewable && (
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer font-semibold">{directorRev ? "Your own rubric score (update)" : "Score it yourself with the rubric (optional)"}</summary>
            <div className="mt-3">
              <ReviewForm action={saveDirectorReview} id={id} initial={directorRev} submitLabel="Save my rubric score" />
            </div>
          </details>
        )}
        <p className="mt-3 text-xs text-foreground/60">
          Approval is blocked while any critical defect is recorded for this version. ZEC approval is ZEC&apos;s own quality check, not GES, NaCCA or WAEC approval.
        </p>
      </section>

      {flagged.length > 0 && (
        <section className={`${box} mt-6`}>
          <h2 className="font-semibold">Possible repeated questions ({flagged.filter((m) => m.status === "open").length} to check)</h2>
          <p className="mt-1 text-sm text-foreground/70">
            The computer found questions worded like ones already in the bank. A flag is not a decision: you decide. Pairs 85% alike or more must be decided
            before approval.
          </p>
          <ul className="mt-3 flex flex-col gap-3 text-sm">
            {flagged.map((m) => (
              <li key={m.id} className="rounded-lg border border-black/10 p-2 dark:border-white/10">
                <p className="font-semibold">
                  {m.q?.label || "?"} · {Math.round(Number(m.score) * 100)}% alike · {m.status === "open" ? "not decided" : m.status.replace("_", " ")}
                </p>
                <p className="line-clamp-3">This paper: {m.q?.prompt}</p>
                <p className="line-clamp-3 text-foreground/75">
                  Bank{m.o?.exam_year ? ` (${m.o.exam_year})` : ""}: {m.o?.prompt}
                </p>
                <form action={decideMatch} className="mt-1 flex flex-wrap gap-1">
                  <input type="hidden" name="id" value={m.id} />
                  <input type="hidden" name="back" value={`/admin/zec/submissions/${id}`} />
                  {[
                    ["exact", "Exact repeat"],
                    ["similar", "Similar question"],
                    ["concept", "Same concept"],
                    ["not_related", "Not related"],
                  ].map(([v, l]) => (
                    <button key={v} name="status" value={v} className="rounded-full border border-black/15 px-3 py-1 text-xs dark:border-white/15">
                      {l}
                    </button>
                  ))}
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {reviewable && (
        <div className="mt-6">
          <SimpleReview
            id={id}
            paperUrl={qpUrl}
            schemeUrl={spUrl}
            alreadyExtracted={
              live.length
                ? live.map((q) => ({
                    key: q.id,
                    parentKey: q.parent_id,
                    label: q.label,
                    qtype: q.qtype as DraftQuestion["qtype"],
                    prompt: q.prompt,
                    options: (q.options as string[]) ?? [],
                    marks: Number(q.marks),
                    is_drawing: q.is_drawing,
                    include: true,
                    scheme: q.marking_points ?? "",
                  }))
                : null
            }
          />
        </div>
      )}

      <details className="mt-6">
        <summary className="cursor-pointer text-sm font-semibold text-foreground/70">Advanced: edit questions one by one</summary>
      {reviewable && (
        <section className={`${box} mt-6`}>
          <h2 className="font-semibold">Step 1 · Extract the questions and the marking scheme</h2>
          <p className="mt-1 text-sm leading-6 text-foreground/75">
            Read the question paper, check every question, then save. Then read the marking scheme and save it to this paper.
            {sub.scheme_in_paper && " This teacher's answers are inside the question paper: reading it moves them into the green answer box under each question."} <strong>Remove any school name,
            logo or letterhead</strong> from the question text and do not attach a page picture that shows them (upload a cropped picture instead).
          </p>
          <div className="mt-3">
            <PdfImport
              classes={classes ?? []}
              subjects={subjects ?? []}
              papers={qp ? [{ id: qp.id, title: `${sub.ref_no} question paper` }] : []}
              preset={{
                submissionId: id,
                classId: sub.class_id,
                subjectId: sub.subject_id,
                questionPaper: qp && qpUrl ? { id: qp.id, url: qpUrl } : null,
                scheme: sp && spUrl ? { id: sp.id, url: spUrl } : null,
              }}
            />
          </div>
        </section>
      )}

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">
          {reviewable ? "Step 2 · Check the extracted questions" : "Extracted questions"} ({live.length}, {totalMarks} marks)
        </h2>
        {!live.length && <p className="mt-2 text-sm text-foreground/70">No questions extracted yet.</p>}
        <ol className="mt-3 flex flex-col gap-2 text-sm">
          {live.map((q) => {
            const needsKey = ["mcq", "tf"].includes(q.qtype) && !q.answer;
            return (
              <li key={q.id} className={`rounded-lg border p-2 ${needsKey ? "border-red-400" : "border-black/10 dark:border-white/10"}`} style={{ marginLeft: q.parent_id ? 16 : 0 }}>
                <p>
                  <strong>{q.label || "?"}</strong> · {TYPE[q.qtype] ?? q.qtype} · {Number(q.marks)} marks
                  {q.is_drawing && " · drawing (on paper)"}
                  {q.image_path && " · 🖼 picture"}
                  {needsKey && <span className="font-semibold text-red-700"> · correct answer missing</span>}{" "}
                  <Link href={`${bankBase}&edit=${q.id}`} className="underline">
                    Edit
                  </Link>
                </p>
                <p className="line-clamp-3 whitespace-pre-line text-foreground/80">{q.prompt}</p>
                {q.marking_points && <p className="mt-1 line-clamp-2 text-xs text-green-900 dark:text-green-300">Scheme: {q.marking_points}</p>}
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-sm">
          Suggested length from the questions: <strong>{rec} minutes</strong>. Teacher asked for {sub.preferred_duration ?? "—"}. Official length on approval:{" "}
          <strong>{len.minutes} minutes</strong>.{len.note && ` ${len.note}`}
        </p>
      </section>

      {reviewable && (
        <section className={`${box} mt-6`}>
          <h2 className="font-semibold">Step 3 · Decide</h2>
          <ActionForm action={approveSubmission} submit="Approve and schedule" className="mt-3 flex flex-col gap-2" buttonClass={primaryButtonClasses}>
            <input type="hidden" name="id" value={id} />
            <label className="text-sm">
              Examination category
              <select name="category" required className={fieldClasses}>
                {(categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Comment to the teacher (optional)
              <textarea name="comment" rows={2} className={fieldClasses} />
            </label>
            <p className="text-xs text-foreground/70">
              Approving runs the timetable check again with the official length, creates a draft examination with these questions and tells the teacher. You then
              publish it from the examination page. The teacher&apos;s PDFs are not given to learners.
            </p>
          </ActionForm>
          <ActionForm action={returnSubmission} submit="Send" className="mt-6 flex flex-col gap-2 border-t border-black/10 pt-4 dark:border-white/10" buttonClass={secondaryButtonClasses}>
            <input type="hidden" name="id" value={id} />
            <label className="text-sm">
              Return for correction or reject
              <select name="decision" className={fieldClasses}>
                <option value="returned">Return for correction</option>
                <option value="rejected">Reject</option>
              </select>
            </label>
            <label className="text-sm">
              Comments and instructions for the teacher
              <textarea name="comment" rows={4} required className={fieldClasses} />
            </label>
          </ActionForm>
        </section>
      )}

      </details>

      {sub.exam_id && (
        <p className="mt-6">
          <Link href={`/admin/zec/exams/${sub.exam_id}`} className={primaryButtonClasses}>
            Open the examination
          </Link>
        </p>
      )}

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">History</h2>
        <ol className="mt-2 flex flex-col gap-1.5 text-sm">
          {(events ?? []).map((e) => (
            <li key={e.id}>
              <span className="text-foreground/60">{ghanaShow(e.at)}</span> · <strong>{e.actor}</strong>: {e.action}
              {e.comment && <span className="block whitespace-pre-line pl-3 text-foreground/80">“{e.comment}”</span>}
            </li>
          ))}
        </ol>
      </section>
    </AdminShell>
  );
}
