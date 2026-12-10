"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, requireLearner } from "@/server/zec/core";
import { type Filters, answerText, markAnswer, newPracticeRef, pastAppearances, pickQuestions } from "@/server/zec/practice";

const UUID = /^[0-9a-f-]{36}$/;
const REF = /^PR-[A-Z0-9]{8}$/;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const SOURCES = ["search", "random", "topic", "revision", "quiz", "timed", "saved", "retry"] as const;
type Source = (typeof SOURCES)[number];

async function createSet(input: { learnerId: string; mode: "instant" | "assessment"; source: Source; title: string; subjectId?: string | null; filters?: Filters; ids: string[]; timeLimit?: number | null }) {
  const s = db();
  for (let i = 0; i < 5; i++) {
    const ref = newPracticeRef();
    const { error } = await s.from("zec_practice_sets").insert({
      ref,
      learner_id: input.learnerId,
      mode: input.mode,
      source: input.source,
      title: input.title.slice(0, 200),
      subject_id: input.subjectId && UUID.test(input.subjectId) ? input.subjectId : null,
      filters: input.filters ?? {},
      question_ids: input.ids,
      time_limit_min: input.timeLimit ?? null,
    });
    if (!error) return ref;
    if (error.code !== "23505") throw new Error(error.message);
  }
  throw new Error("Could not start practice.");
}

const back = (path: string, msg: string): never => redirect(`${path}${path.includes("?") ? "&" : "?"}problem=${encodeURIComponent(msg)}`);

/** Random practice, quizzes, timed tests, topic and revision practice: questions chosen by ZEC from the approved bank. */
export async function startPractice(f: FormData) {
  const me = await requireLearner();
  const from = text(f, "from").startsWith("/zec/learn") ? text(f, "from") : "/zec/learn";
  if (me.status !== "approved") back(from, "Your account is inactive. Ask ZIVA to reactivate it.");
  const source = (SOURCES as readonly string[]).includes(text(f, "source")) ? (text(f, "source") as Source) : "random";
  const timed = source === "timed";
  const mode = timed || text(f, "mode") === "assessment" ? "assessment" : "instant";
  const count = [5, 10, 20, 30, 40, 50].includes(Number(text(f, "count"))) ? Number(text(f, "count")) : 10;
  const subjectId = text(f, "subject");
  if (!UUID.test(subjectId)) back(from, "Choose a subject.");
  const topics = f.getAll("topic").map(String).filter(Boolean).slice(0, 30);
  const classId = text(f, "class");
  const filters: Filters = { subjectId, classId: UUID.test(classId) ? classId : undefined, topics: topics.length ? topics : undefined, collection: text(f, "collection") || undefined };
  const ids = await pickQuestions(me.id, filters, count, text(f, "difficulty") || "mixed");
  if (!ids.length) back(from, "No approved questions match your choice yet. Try another class, topic or difficulty.");
  const { data: subj } = await db().from("zec_subjects").select("name").eq("id", subjectId).maybeSingle();
  const { data: qs } = await db().from("zec_questions").select("marks").in("id", ids);
  const marks = (qs ?? []).reduce((n, q) => n + Number(q.marks), 0);
  const title = `${subj?.name ?? "Practice"}${topics.length ? ` · ${topics.slice(0, 3).join(", ")}${topics.length > 3 ? "…" : ""}` : ""}`;
  const ref = await createSet({
    learnerId: me.id,
    mode,
    source,
    title,
    subjectId,
    filters: { ...filters, difficulty: text(f, "difficulty") || "mixed" },
    ids,
    // Timed tests: about 1.5 minutes per mark (at least 5 minutes).
    timeLimit: timed ? Math.min(300, Math.max(5, Math.round(marks * 1.5))) : null,
  });
  redirect(`/zec/learn/set/${ref}`);
}

/** Practise questions the learner picked (from search results, saved questions or mistakes). */
export async function startChosen(f: FormData) {
  const me = await requireLearner();
  const from = text(f, "from").startsWith("/zec/learn") ? text(f, "from") : "/zec/learn";
  if (me.status !== "approved") back(from, "Your account is inactive. Ask ZIVA to reactivate it.");
  const source = (["search", "saved", "retry"] as const).find((x) => x === text(f, "source")) ?? "search";
  const wanted = [...new Set(f.getAll("q").map(String).filter((x) => UUID.test(x)))].slice(0, 50);
  if (!wanted.length) back(from, "Choose at least one question.");
  // Only questions that are still open to practice.
  const { data: ok } = await db().from("zec_practice_questions").select("id").in("id", wanted);
  const allowed = new Set((ok ?? []).map((x) => x.id));
  const ids = wanted.filter((x) => allowed.has(x));
  if (!ids.length) back(from, "Those questions are not available for practice now.");
  const ref = await createSet({
    learnerId: me.id,
    mode: text(f, "mode") === "assessment" ? "assessment" : "instant",
    source,
    title: source === "saved" ? "My saved questions" : source === "retry" ? "Retry my mistakes" : "Chosen questions",
    ids,
  });
  redirect(`/zec/learn/set/${ref}`);
}

async function mySet(ref: string) {
  const me = await requireLearner();
  if (!REF.test(ref)) return null;
  const { data } = await db().from("zec_practice_sets").select("id, learner_id, mode, status, question_ids, time_limit_min, created_at").eq("ref", ref).maybeSingle();
  if (!data || data.learner_id !== me.id) return null;
  return { me, set: data as { id: string; learner_id: string; mode: string; status: string; question_ids: string[]; time_limit_min: number | null; created_at: string } };
}

export type Feedback = {
  isCorrect: boolean | null;
  correct: string;
  explanation: string;
  scheme: string;
  appearances: { text: string; kind: string }[];
  teacherAssessment: boolean;
};

async function feedbackFor(questionId: string, isCorrect: boolean | null): Promise<Feedback> {
  const { data: q } = await db().from("zec_questions").select("qtype, options, answer, explanation, marking_points, model_answer, is_drawing").eq("id", questionId).single();
  const app = (await pastAppearances([questionId])).get(questionId) ?? [];
  return {
    isCorrect,
    correct: q ? answerText(q) : "",
    explanation: q?.explanation ?? "",
    scheme: [q?.model_answer, q?.marking_points].filter(Boolean).join("\n\n"),
    appearances: app,
    teacherAssessment: Boolean(q?.is_drawing || q?.qtype === "practical"),
  };
}

/** Instant feedback mode: marks one answer and returns the correct answer and explanation. */
export async function answerInstant(input: { ref: string; questionId: string; choice?: string | null; text?: string; seconds?: number }): Promise<Feedback | { error: string }> {
  const ctx = await mySet(input.ref);
  if (!ctx) return { error: "Practice not found." };
  if (ctx.set.mode !== "instant") return { error: "This is an assessment: submit the whole set." };
  if (!UUID.test(input.questionId) || !ctx.set.question_ids.includes(input.questionId)) return { error: "Unknown question." };
  // A question that has since been put into an upcoming examination is no longer open to practice.
  const { data: open } = await db().from("zec_practice_questions").select("id").eq("id", input.questionId).maybeSingle();
  if (!open) return { error: "This question is no longer available for practice." };
  const { data: q } = await db().from("zec_questions").select("qtype, marks, is_drawing, answer").eq("id", input.questionId).single();
  if (!q) return { error: "Unknown question." };
  const m = markAnswer(q, { choice: input.choice ?? null, text: input.text ?? "" });
  await db()
    .from("zec_practice_answers")
    .upsert(
      {
        set_id: ctx.set.id,
        learner_id: ctx.me.id,
        question_id: input.questionId,
        choice: input.choice ?? null,
        answer_text: (input.text ?? "").slice(0, 4000),
        is_correct: m.isCorrect,
        marks_awarded: m.marks,
        seconds: Number.isFinite(input.seconds) ? Math.max(0, Math.min(86400, Math.round(input.seconds!))) : null,
        answered_at: new Date().toISOString(),
      },
      { onConflict: "set_id,question_id" },
    );
  return feedbackFor(input.questionId, m.isCorrect);
}

/** Finishes a set. Assessment mode: marks every answer at once; feedback is shown on the results page. */
export async function finishSet(input: { ref: string; answers?: { questionId: string; choice?: string | null; text?: string }[] }): Promise<{ error?: string; ok?: boolean }> {
  const ctx = await mySet(input.ref);
  if (!ctx) return { error: "Practice not found." };
  if (ctx.set.status === "submitted") return { ok: true };
  const s = db();
  const { data: qs } = await s.from("zec_questions").select("id, qtype, marks, is_drawing, answer").in("id", ctx.set.question_ids);
  if (ctx.set.mode === "assessment") {
    const given = new Map((input.answers ?? []).filter((a) => UUID.test(a.questionId)).map((a) => [a.questionId, a]));
    const rows = (qs ?? []).map((q) => {
      const a = given.get(q.id);
      const m = markAnswer(q, { choice: a?.choice ?? null, text: a?.text ?? "" });
      return {
        set_id: ctx.set.id,
        learner_id: ctx.me.id,
        question_id: q.id,
        choice: a?.choice ?? null,
        answer_text: (a?.text ?? "").slice(0, 4000),
        is_correct: m.isCorrect,
        marks_awarded: m.marks,
        answered_at: new Date().toISOString(),
      };
    });
    if (rows.length) await s.from("zec_practice_answers").upsert(rows, { onConflict: "set_id,question_id" });
  }
  // Score only what a machine can mark; theory answers are checked by the learner against the scheme.
  const { data: ans } = await s.from("zec_practice_answers").select("question_id, marks_awarded").eq("set_id", ctx.set.id);
  const markable = (ans ?? []).filter((a) => a.marks_awarded !== null);
  const max = (qs ?? []).filter((q) => markable.some((a) => a.question_id === q.id)).reduce((n, q) => n + Number(q.marks), 0);
  const score = markable.reduce((n, a) => n + Number(a.marks_awarded), 0);
  await s.from("zec_practice_sets").update({ status: "submitted", submitted_at: new Date().toISOString(), score, max_score: max }).eq("id", ctx.set.id);
  revalidatePath("/zec/learn", "layout");
  return { ok: true };
}

/** Save or unsave a question for later. */
export async function toggleSaved(f: FormData) {
  const me = await requireLearner();
  const id = text(f, "save") || text(f, "q");
  if (!UUID.test(id)) return;
  const s = db();
  const { data: had } = await s.from("zec_saved_questions").select("question_id").eq("learner_id", me.id).eq("question_id", id).maybeSingle();
  if (had) await s.from("zec_saved_questions").delete().eq("learner_id", me.id).eq("question_id", id);
  else {
    const { data: ok } = await s.from("zec_practice_questions").select("id").eq("id", id).maybeSingle();
    if (ok) await s.from("zec_saved_questions").insert({ learner_id: me.id, question_id: id });
  }
  revalidatePath("/zec/learn", "layout");
}
