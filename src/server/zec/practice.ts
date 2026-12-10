import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "@/server/zec/core";

// Learner practice (plan 2). Completely separate from formal examinations.
// Learners only ever see questions from the zec_practice_questions view: approved, not archived, and never a
// question from an examination whose results are not released yet. Answers are never sent before the learner answers.

export const COLLECTION_LABEL: Record<string, string> = { past: "Past question", official: "ZEC question", ai: "AI practice (unverified)" };
export const DIFFICULTY_LABEL: Record<string, string> = { easy: "Easy", intermediate: "Intermediate", difficult: "Difficult" };
export const TYPE_LABEL: Record<string, string> = {
  mcq: "Multiple choice",
  tf: "True or false",
  gap: "Fill in the gap",
  short: "Short answer",
  essay: "Theory / essay",
  practical: "Practical",
};

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const newPracticeRef = () => "PR-" + Array.from(randomBytes(8), (b) => ALPHABET[b % ALPHABET.length]).join("");
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export type Filters = {
  classId?: string;
  subjectId?: string;
  strand?: string;
  subStrand?: string;
  topic?: string;
  topics?: string[];
  year?: number;
  collection?: string;
  qtype?: string;
  difficulty?: string;
  q?: string;
};

/** Safe columns for a question shown to a learner BEFORE answering (no answer key, no scheme). */
export const ASK_COLS =
  "id, parent_id, class_id, subject_id, strand, sub_strand, topic, qtype, label, prompt, options, marks, is_drawing, image_path, collection, difficulty, source, paper_section, exam_year, year_verified";

const UUID = /^[0-9a-f-]{36}$/;

/** Builds a query on the practice view with the learner's filters. */
export function practiceQuery(f: Filters, cols = ASK_COLS) {
  let q = db().from("zec_practice_questions").select(cols);
  if (f.classId && UUID.test(f.classId)) q = q.eq("class_id", f.classId);
  if (f.subjectId && UUID.test(f.subjectId)) q = q.eq("subject_id", f.subjectId);
  if (f.strand) q = q.eq("strand", f.strand);
  if (f.subStrand) q = q.eq("sub_strand", f.subStrand);
  if (f.topic) q = q.eq("topic", f.topic);
  if (f.topics?.length) q = q.in("topic", f.topics.slice(0, 30));
  // A year filter only finds verified years: ZEC never presents an unverified year as fact.
  if (f.year) q = q.eq("exam_year", f.year).eq("year_verified", true);
  if (f.collection && ["past", "official", "ai"].includes(f.collection)) q = q.eq("collection", f.collection);
  if (f.qtype && f.qtype in TYPE_LABEL) q = q.eq("qtype", f.qtype);
  if (f.difficulty && f.difficulty in DIFFICULTY_LABEL) q = q.eq("difficulty", f.difficulty);
  if (f.q && f.q.trim().length >= 2) q = q.ilike("prompt", `%${f.q.trim().replace(/[%_,()]/g, " ").slice(0, 60)}%`);
  return q;
}

export function readFilters(sp: Record<string, string | string[] | undefined>): Filters {
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim().slice(0, 200) || undefined;
  };
  const year = Number(one("year"));
  return {
    classId: one("class"),
    subjectId: one("subject"),
    strand: one("strand"),
    subStrand: one("sub_strand"),
    topic: one("topic"),
    year: Number.isInteger(year) && year > 1980 && year < 2100 ? year : undefined,
    collection: one("collection"),
    qtype: one("qtype"),
    difficulty: one("difficulty"),
    q: one("q"),
  };
}

/** Marks what a machine can mark. null = theory/drawing: the learner checks against the marking scheme. */
export function markAnswer(
  q: { qtype: string; marks: number; is_drawing: boolean; answer: unknown },
  a: { choice?: string | null; text?: string },
): { isCorrect: boolean | null; marks: number | null } {
  const key = q.answer as { correct?: number | boolean; accepted?: string[] } | null;
  const blank = !a.choice && !(a.text ?? "").trim();
  if (q.is_drawing) return { isCorrect: null, marks: null };
  if (q.qtype === "mcq" && typeof key?.correct === "number") {
    const ok = !blank && Number(a.choice) === key.correct;
    return { isCorrect: ok, marks: ok ? Number(q.marks) : 0 };
  }
  if (q.qtype === "tf" && typeof key?.correct === "boolean") {
    const ok = !blank && a.choice === String(key.correct);
    return { isCorrect: ok, marks: ok ? Number(q.marks) : 0 };
  }
  if ((q.qtype === "gap" || q.qtype === "short") && key?.accepted?.length) {
    const ok = !blank && key.accepted.some((x) => norm(x) === norm(a.text ?? ""));
    // A wrong-looking short answer may be valid wording: show the scheme and let the learner judge.
    return ok ? { isCorrect: true, marks: Number(q.marks) } : q.qtype === "gap" ? { isCorrect: false, marks: 0 } : { isCorrect: null, marks: null };
  }
  return { isCorrect: null, marks: null };
}

/** The correct answer in words, for feedback after answering. */
export function answerText(q: { qtype: string; options: unknown; answer: unknown }): string {
  const key = q.answer as { correct?: number | boolean; accepted?: string[] } | null;
  if (q.qtype === "mcq" && typeof key?.correct === "number") {
    const opts = Array.isArray(q.options) ? (q.options as string[]) : [];
    return `${String.fromCharCode(65 + key.correct)}. ${opts[key.correct] ?? ""}`;
  }
  if (q.qtype === "tf" && typeof key?.correct === "boolean") return key.correct ? "True" : "False";
  if (key?.accepted?.length) return key.accepted.join(" / ");
  return "";
}

/** "BECE 2019 – Paper 1": only for verified years. */
export const appearance = (x: { source: string; exam_year: number | null; year_verified: boolean; paper_section: string }) =>
  x.exam_year && x.year_verified ? [x.source || "Examination", String(x.exam_year)].join(" ") + (x.paper_section ? ` – ${x.paper_section}` : "") : null;

/** Verified past appearances of a question: itself, plus repeats a person confirmed. Never invented. */
export async function pastAppearances(questionIds: string[]): Promise<Map<string, { text: string; kind: string }[]>> {
  const out = new Map<string, { text: string; kind: string }[]>();
  if (!questionIds.length) return out;
  const s = db();
  const cols = "id, source, exam_year, year_verified, paper_section";
  const [{ data: own }, { data: m1 }, { data: m2 }] = await Promise.all([
    s.from("zec_questions").select(cols).in("id", questionIds),
    s.from("zec_question_matches").select(`question_id, status, o:zec_questions!zec_question_matches_match_id_fkey(${cols})`).in("question_id", questionIds).in("status", ["exact", "similar", "concept"]),
    s.from("zec_question_matches").select(`match_id, status, o:zec_questions!zec_question_matches_question_id_fkey(${cols})`).in("match_id", questionIds).in("status", ["exact", "similar", "concept"]),
  ]);
  const KIND: Record<string, string> = { exact: "Exact repeat", similar: "Similar question", concept: "Same concept" };
  const add = (id: string, text: string | null, kind: string) => {
    if (!text) return;
    const list = out.get(id) ?? [];
    if (!list.some((x) => x.text === text)) list.push({ text, kind });
    out.set(id, list);
  };
  type Q = { id: string; source: string; exam_year: number | null; year_verified: boolean; paper_section: string };
  for (const q of (own ?? []) as Q[]) add(q.id, appearance(q), "This question");
  for (const m of (m1 ?? []) as unknown as { question_id: string; status: string; o: Q | null }[]) if (m.o) add(m.question_id, appearance(m.o), KIND[m.status]);
  for (const m of (m2 ?? []) as unknown as { match_id: string; status: string; o: Q | null }[]) if (m.o) add(m.match_id, appearance(m.o), KIND[m.status]);
  return out;
}

/** Signed picture links for questions (10 minutes). */
export async function imageLinks(paths: (string | null)[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const p of [...new Set(paths.filter((x): x is string => Boolean(x)))]) {
    const url = (await db().storage.from("zec-files").createSignedUrl(p, 600)).data?.signedUrl;
    if (url) out.set(p, url);
  }
  return out;
}

/**
 * Chooses questions for a set: from the pool matching the filters, preferring ones the learner has not tried
 * (or got wrong), shuffled, with no repeats inside the set.
 */
export async function pickQuestions(learnerId: string, f: Filters, count: number, difficulty?: string): Promise<string[]> {
  const { data: pool } = await practiceQuery({ ...f, difficulty: difficulty && difficulty !== "mixed" ? difficulty : undefined }, "id").limit(2000);
  const ids = ((pool ?? []) as unknown as { id: string }[]).map((x) => x.id);
  if (!ids.length) return [];
  const { data: tried } = await db().from("zec_practice_answers").select("question_id, is_correct").eq("learner_id", learnerId).in("question_id", ids.slice(0, 1000));
  const right = new Set((tried ?? []).filter((t) => t.is_correct === true).map((t) => t.question_id));
  const seen = new Set((tried ?? []).map((t) => t.question_id));
  const shuffle = <T,>(a: T[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = randomBytes(4).readUInt32BE() % (i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const fresh = shuffle(ids.filter((x) => !seen.has(x)));
  const wrong = shuffle(ids.filter((x) => seen.has(x) && !right.has(x)));
  const done = shuffle(ids.filter((x) => right.has(x)));
  return [...fresh, ...wrong, ...done].slice(0, count);
}

export type QMedia = { pictures: { url: string; caption: string; alt: string }[]; options: Record<number, string> };

/** Approved library pictures for questions (question pictures and picture answer options), with short-lived links. */
export async function mediaFor(questionIds: string[]): Promise<Map<string, QMedia>> {
  const out = new Map<string, QMedia>();
  if (!questionIds.length) return out;
  const { data } = await db()
    .from("zec_question_media")
    .select("question_id, caption, option_index, sort, zec_media!inner(title, storage_path, status)")
    .in("question_id", questionIds)
    .eq("zec_media.status", "approved")
    .order("sort");
  const rows = (data ?? []) as unknown as { question_id: string; caption: string; option_index: number | null; zec_media: { title: string; storage_path: string } }[];
  const links = await imageLinks(rows.map((r) => r.zec_media.storage_path));
  for (const r of rows) {
    const url = links.get(r.zec_media.storage_path);
    if (!url) continue;
    const m = out.get(r.question_id) ?? { pictures: [], options: {} };
    if (r.option_index === null) m.pictures.push({ url, caption: r.caption, alt: r.caption || r.zec_media.title || "Picture for this question" });
    else m.options[r.option_index] = url;
    out.set(r.question_id, m);
  }
  return out;
}
