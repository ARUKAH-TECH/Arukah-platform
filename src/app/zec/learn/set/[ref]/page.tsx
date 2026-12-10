import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db, requireLearner } from "@/server/zec/core";
import { COLLECTION_LABEL, answerText, appearance, imageLinks, mediaFor, pastAppearances } from "@/server/zec/practice";
import { ZoomImage } from "@/features/zec/ZoomImage";
import { PracticeRunner, type RunQ } from "@/features/zec/PracticeRunner";
import { startChosen, toggleSaved } from "@/features/zec/practiceActions";
import { Card } from "../../../Card";

export const metadata: Metadata = { title: "Practice" };
export const dynamic = "force-dynamic";

type Q = {
  id: string;
  parent_id: string | null;
  qtype: string;
  label: string | null;
  prompt: string;
  options: string[] | null;
  marks: number;
  is_drawing: boolean;
  image_path: string | null;
  collection: string;
  source: string;
  exam_year: number | null;
  year_verified: boolean;
  paper_section: string;
};

export default async function PracticeSet({ params }: PageProps<"/zec/learn/set/[ref]">) {
  const me = await requireLearner();
  const { ref } = await params;
  if (!/^PR-[A-Z0-9]{8}$/.test(ref)) notFound();
  const s = db();
  const { data: set } = await s.from("zec_practice_sets").select("id, learner_id, ref, mode, title, status, question_ids, time_limit_min, created_at, score, max_score").eq("ref", ref).maybeSingle();
  if (!set || set.learner_id !== me.id) notFound();
  const ids = set.question_ids as string[];
  // Only questions still open to practice are shown (never one now in an upcoming examination).
  const { data: open } = await s.from("zec_practice_questions").select("id").in("id", ids);
  const allowed = new Set((open ?? []).map((x) => x.id));
  const { data: qrows } = await s
    .from("zec_questions")
    .select("id, parent_id, qtype, label, prompt, options, marks, is_drawing, image_path, collection, source, exam_year, year_verified, paper_section")
    .in("id", ids.filter((x) => allowed.has(x)));
  const byId = new Map(((qrows ?? []) as Q[]).map((q) => [q.id, q]));
  const qs = ids.map((x) => byId.get(x)).filter((q): q is Q => Boolean(q));
  const parentIds = [...new Set(qs.map((q) => q.parent_id).filter((x): x is string => Boolean(x)))];
  const { data: parents } = parentIds.length ? await s.from("zec_questions").select("id, label, prompt").in("id", parentIds) : { data: [] };
  const parentOf = new Map((parents ?? []).map((p) => [p.id, `${p.label ? `${p.label}. ` : ""}${p.prompt}`]));
  const [imgs, media] = await Promise.all([imageLinks(qs.map((q) => q.image_path)), mediaFor(qs.map((q) => q.id))]);
  const { data: answers } = await s.from("zec_practice_answers").select("question_id, choice, answer_text, is_correct, marks_awarded").eq("set_id", set.id);
  const ans = new Map((answers ?? []).map((a) => [a.question_id, a]));
  const badge = (q: Q) => [COLLECTION_LABEL[q.collection], appearance(q)].filter(Boolean).join(" · ");

  if (set.status === "open") {
    const run: RunQ[] = qs.map((q) => ({
      id: q.id,
      label: q.label,
      qtype: q.qtype,
      prompt: q.prompt,
      parentPrompt: q.parent_id ? (parentOf.get(q.parent_id) ?? null) : null,
      options: Array.isArray(q.options) ? q.options : [],
      marks: Number(q.marks),
      isDrawing: q.is_drawing,
      image: q.image_path ? (imgs.get(q.image_path) ?? null) : null,
      pictures: media.get(q.id)?.pictures ?? [],
      optionPictures: media.get(q.id)?.options ?? {},
      badge: badge(q),
    }));
    return (
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">{set.title || "Practice"}</h1>
          <p className="text-xs text-foreground/60">
            {set.ref} · {set.mode === "instant" ? "Instant feedback" : set.time_limit_min ? `Timed test (${set.time_limit_min} min)` : "Assessment: results after you submit"}
          </p>
        </div>
        <PracticeRunner refNo={set.ref} mode={set.mode as "instant" | "assessment"} questions={run} timeLimitMin={set.time_limit_min} startedAt={set.created_at} done={[...ans.keys()].filter((k) => allowed.has(k))} />
      </div>
    );
  }

  // Submitted: answers, correct answers, explanations and verified past appearances.
  const { data: keys } = await s.from("zec_questions").select("id, qtype, options, answer, explanation, marking_points, model_answer").in("id", qs.map((q) => q.id));
  const keyOf = new Map((keys ?? []).map((k) => [k.id, k]));
  const apps = await pastAppearances(qs.map((q) => q.id));
  const { data: saved } = await s.from("zec_saved_questions").select("question_id").eq("learner_id", me.id);
  const isSaved = new Set((saved ?? []).map((x) => x.question_id));
  const wrong = qs.filter((q) => ans.get(q.id)?.is_correct === false).map((q) => q.id);
  const pct = set.max_score ? Math.round((Number(set.score) / Number(set.max_score)) * 100) : null;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight">{set.title || "Practice"} · results</h1>
        <p className="text-xs text-foreground/60">{set.ref} · practice only: it does not change any examination result</p>
      </div>
      <Card>
        <p className="text-2xl font-bold">
          {set.max_score ? `${Number(set.score)} / ${Number(set.max_score)} (${pct}%)` : "Checked against the marking scheme"}
        </p>
        <p className="text-sm text-foreground/70">Score counts questions ZEC can mark automatically. Check theory answers against the marking scheme below.</p>
        {wrong.length > 0 && (
          <form action={startChosen} className="mt-3">
            <input type="hidden" name="source" value="retry" />
            <input type="hidden" name="from" value={`/zec/learn/set/${set.ref}`} />
            {wrong.map((id) => (
              <input key={id} type="hidden" name="q" value={id} />
            ))}
            <button className="rounded-full bg-[#0b3d91] px-5 py-2.5 font-semibold text-white">🔁 Retry my {wrong.length} mistake(s)</button>
          </form>
        )}
      </Card>
      <ol className="flex flex-col gap-3">
        {qs.map((q, i) => {
          const a = ans.get(q.id);
          const k = keyOf.get(q.id);
          const opts = Array.isArray(q.options) ? q.options : [];
          const given = a ? (q.qtype === "mcq" && a.choice !== null ? `${String.fromCharCode(65 + Number(a.choice))}. ${opts[Number(a.choice)] ?? ""}` : q.qtype === "tf" ? (a.choice === "true" ? "True" : a.choice === "false" ? "False" : "") : a.answer_text) : "";
          return (
            <li key={q.id} className="rounded-2xl border border-black/10 bg-white p-4 text-sm dark:border-white/10 dark:bg-zinc-900">
              <p className="text-xs text-foreground/60">
                {i + 1}. {badge(q)} · {Number(q.marks)} mark(s)
              </p>
              {q.parent_id && parentOf.get(q.parent_id) && <p className="mt-1 whitespace-pre-line text-foreground/70">{parentOf.get(q.parent_id)}</p>}
              <p className="mt-1 whitespace-pre-line">{q.prompt}</p>
              {(q.image_path || (media.get(q.id)?.pictures ?? []).length > 0) && (
                <div className="mt-2 flex flex-wrap gap-3">
                  {q.image_path && imgs.get(q.image_path) && <ZoomImage src={imgs.get(q.image_path)!} alt="Picture for this question" />}
                  {(media.get(q.id)?.pictures ?? []).map((p) => (
                    <ZoomImage key={p.url} src={p.url} alt={p.alt} caption={p.caption} />
                  ))}
                </div>
              )}
              <p className={`mt-2 font-semibold ${a?.is_correct === true ? "text-green-800" : a?.is_correct === false ? "text-red-700" : "text-foreground/80"}`}>
                {a?.is_correct === true ? "✅" : a?.is_correct === false ? "❌" : "📘"} Your answer: {given || "(no answer)"}
              </p>
              {k && answerText(k) && <p>Correct answer: <strong>{answerText(k)}</strong></p>}
              {k?.explanation && <p className="mt-1 whitespace-pre-line">{k.explanation}</p>}
              {(k?.model_answer || k?.marking_points) && <p className="mt-1 whitespace-pre-line text-foreground/80">Marking scheme: {[k.model_answer, k.marking_points].filter(Boolean).join("\n")}</p>}
              {(q.is_drawing || q.qtype === "practical") && <p className="mt-1 text-amber-900">TEACHER ASSESSMENT REQUIRED: show this work to your subject teacher.</p>}
              {(apps.get(q.id) ?? []).length > 0 && (
                <p className="mt-1 text-xs text-foreground/70">Appeared in: {(apps.get(q.id) ?? []).map((x) => `${x.text}${x.kind !== "This question" ? ` (${x.kind.toLowerCase()})` : ""}`).join(" · ")}</p>
              )}
              <form action={toggleSaved} className="mt-1">
                <input type="hidden" name="q" value={q.id} />
                <button className="text-xs underline">{isSaved.has(q.id) ? "🔖 Saved (tap to remove)" : "Save this question"}</button>
              </form>
            </li>
          );
        })}
      </ol>
      <Link href="/zec/learn" className="text-center text-sm underline">
        Back to Learn &amp; practise
      </Link>
    </div>
  );
}
