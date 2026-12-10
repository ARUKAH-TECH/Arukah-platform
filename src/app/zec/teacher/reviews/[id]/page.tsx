import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/server/zec/core";
import { isSenior, reviewerFor } from "@/server/zec/teacher";
import { ReviewForm, ReviewerFileButton } from "@/features/zec/ReviewForm";
import { reviewerFileLink, saveReview } from "@/features/zec/reviewActions";
import { RECOMMEND, band, criticalLabel } from "@/features/zec/rubric";
import { Card } from "../../../Card";

export const metadata: Metadata = { title: "Review a submission" };
export const dynamic = "force-dynamic";

type Rev = { id: string; reviewer_id: string | null; kind: string; total: number; critical: string[]; observations: string; recommendation: string; scores: Record<string, number> };

export default async function ReviewOne({ params }: PageProps<"/zec/teacher/reviews/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const ctx = await reviewerFor(id);
  if (!ctx) notFound();
  const { me, sub } = ctx;
  const s = db();
  const [{ data: info }, { data: qs }, { data: revs }] = await Promise.all([
    s
      .from("zec_submissions")
      .select("ref_no, title, instructions, preferred_duration, scheme_in_paper, question_paper_id, scheme_paper_id, zec_subjects(name), zec_classes(name)")
      .eq("id", id)
      .single(),
    s.from("zec_questions").select("id, label, qtype, prompt, options, marks, answer, marking_points, parent_id").eq("submission_id", id).eq("is_archived", false).order("sort"),
    s.from("zec_reviews").select("id, reviewer_id, kind, total, critical, observations, recommendation, scores").eq("submission_id", id).eq("round", sub.round),
  ]);
  if (!info) notFound();
  const all = (revs ?? []) as Rev[];
  const mine = all.find((r) => r.reviewer_id === me.id && r.kind === "review") ?? null;
  const mySenior = all.find((r) => r.reviewer_id === me.id && r.kind === "senior") ?? null;
  const others = all.filter((r) => r.kind === "review" && r.reviewer_id !== me.id);
  const senior = isSenior(me);
  const qids = (qs ?? []).map((q) => q.id);
  const { data: flags } = qids.length
    ? await s.from("zec_question_matches").select("question_id, score, status").in("question_id", qids).neq("status", "not_related")
    : { data: [] };
  const flagOf = new Map((flags ?? []).map((m) => [m.question_id, m]));

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{info.title}</h1>
        <p className="text-sm text-foreground/70">
          {(info.zec_subjects as unknown as { name: string }).name} · {(info.zec_classes as unknown as { name: string }).name} · {info.ref_no}
          {sub.round > 1 && ` · corrected version (round ${sub.round})`} · {info.preferred_duration ?? "?"} minutes
        </p>
      </div>
      <Card title="The paper">
        {info.instructions && <p className="mb-3 whitespace-pre-line rounded-lg bg-black/5 p-3 text-sm dark:bg-white/5">{info.instructions}</p>}
        <div className="flex flex-wrap gap-2">
          {info.question_paper_id && <ReviewerFileButton get={reviewerFileLink.bind(null, id, "questions")} label="📄 Question paper" />}
          {info.scheme_paper_id ? (
            <ReviewerFileButton get={reviewerFileLink.bind(null, id, "scheme")} label="📄 Marking scheme" />
          ) : info.scheme_in_paper ? (
            <span className="text-sm text-green-800">Marking scheme is inside the question paper</span>
          ) : (
            <span className="text-sm text-red-700">No marking scheme</span>
          )}
        </div>
        {(qs ?? []).length > 0 && (
          <ol className="mt-4 flex flex-col gap-2 text-sm">
            {(qs ?? []).map((q) => {
              const f = flagOf.get(q.id);
              return (
                <li key={q.id} className="rounded-lg border border-black/10 p-2 dark:border-white/10" style={{ marginLeft: q.parent_id ? 16 : 0 }}>
                  <p>
                    <strong>{q.label || "?"}</strong> · {Number(q.marks)} marks
                    {f && <span className="ml-1 rounded-full bg-amber-100 px-2 text-xs text-amber-950">possible repeat ({Math.round(Number(f.score) * 100)}% alike)</span>}
                  </p>
                  <p className="whitespace-pre-line">{q.prompt}</p>
                  {Array.isArray(q.options) && q.options.length > 0 && (
                    <ul className="ml-4 list-[upper-alpha]">
                      {(q.options as string[]).map((o, i) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                  )}
                  {(q.answer || q.marking_points) && (
                    <p className="mt-1 text-xs text-green-900 dark:text-green-300">Scheme: {[q.answer ? JSON.stringify(q.answer) : "", q.marking_points].filter(Boolean).join(" — ")}</p>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      <Card title={mine ? "Your evaluation (you can update it)" : "Your evaluation"}>
        <ReviewForm action={saveReview} id={id} kind="review" initial={mine} />
      </Card>

      {senior && (
        <>
          <Card title={`Other reviewers (${others.length})`}>
            {!others.length && <p className="text-sm text-foreground/70">No other reviews yet.</p>}
            <ul className="flex flex-col gap-2 text-sm">
              {others.map((r) => (
                <li key={r.id} className="rounded-lg border border-black/10 p-2 dark:border-white/10">
                  <strong>
                    {r.total}/100 ({band(r.total).label})
                  </strong>{" "}
                  · {RECOMMEND[r.recommendation]}
                  {r.critical.length > 0 && <span className="text-red-700"> · critical: {r.critical.map(criticalLabel).join(", ")}</span>}
                  {r.observations && <span className="block whitespace-pre-line text-foreground/80">{r.observations}</span>}
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Consolidated recommendation to the Director">
            <p className="mb-3 text-sm text-foreground/75">Check that the reviews are complete and consistent, settle disagreements where you can, and send one combined recommendation.</p>
            <ReviewForm action={saveReview} id={id} kind="senior" initial={mySenior} submitLabel="Save the consolidated recommendation" />
          </Card>
        </>
      )}
      <Link href="/zec/teacher/reviews" className="text-center text-sm underline">
        Back to the review list
      </Link>
    </div>
  );
}
