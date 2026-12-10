import "server-only";
import { db } from "@/server/zec/core";
import { allowedSubjects, requireTeacher, type ZecTeacher } from "@/server/zec/teacher";
import { zecName, type PaperQ } from "@/server/zec/paperPdf";

// The teachers' question bank: papers and questions in the teacher's own subject(s).
// Written papers (and past BECE / approved questions) can be read with their marking schemes and downloaded as a
// ZEC-watermarked PDF. Papers not yet written by learners can only be read on screen: no answers, no download.
// School names are always shown as "ZIVA EXAMINATION CONSULT".

const UUID = /^[0-9a-f-]{36}$/;

export async function bankTeacher(): Promise<{ me: ZecTeacher; subjects: { id: string; name: string }[] } | null> {
  const me = await requireTeacher();
  if (me.status !== "approved") return null;
  const subjects = (await allowedSubjects(me.id)).map((x) => ({ id: x.id, name: x.name }));
  return { me, subjects };
}

/** Every school name ZEC knows (teachers' and learners'), to be replaced with "ZEC". */
export async function knownSchools(): Promise<string[]> {
  const s = db();
  const [{ data: t }, { data: l }] = await Promise.all([s.from("zec_teachers").select("school"), s.from("zec_learners").select("school").limit(5000)]);
  return [...(t ?? []), ...(l ?? [])].map((x) => String(x.school ?? ""));
}

export const isWritten = (status: string) => status === "closed";

type ExamQ = { id: string; parent_eq_id: string | null; label: string | null; qtype: string; prompt: string; options: unknown; marks: number; answer: unknown; marking_points: string | null; model_answer: string | null; is_drawing: boolean };

const keyText = (q: { qtype: string; options: unknown; answer: unknown }) => {
  const k = q.answer as { correct?: number | boolean; accepted?: string[] } | null;
  const opts = Array.isArray(q.options) ? (q.options as string[]) : [];
  if (q.qtype === "mcq" && typeof k?.correct === "number") return `${String.fromCharCode(65 + k.correct)}. ${opts[k.correct] ?? ""}`;
  if (q.qtype === "tf" && typeof k?.correct === "boolean") return k.correct ? "True" : "False";
  return k?.accepted?.join(" / ") ?? "";
};

/** One examination paper for a teacher of its subject. Answers only once the paper has been written. */
export async function examPaper(examId: string, subjects: { id: string }[]) {
  if (!UUID.test(examId)) return null;
  const s = db();
  const { data: e } = await s.from("zec_exams").select("id, title, status, subject_id, opens_at, duration_min, instructions, zec_subjects(name), zec_classes(name), zec_categories(name)").eq("id", examId).maybeSingle();
  if (!e || !subjects.some((x) => x.id === e.subject_id) || e.status === "cancelled") return null;
  const written = isWritten(e.status);
  const [{ data: qs }, schools] = await Promise.all([
    s.from("zec_exam_questions").select("id, parent_eq_id, label, qtype, prompt, options, marks, answer, marking_points, model_answer, is_drawing").eq("exam_id", examId).order("sort"),
    knownSchools(),
  ]);
  const z = (t: string) => zecName(t, schools);
  const questions: PaperQ[] = ((qs ?? []) as ExamQ[]).map((q) => ({
    label: q.label,
    prompt: z(q.prompt),
    options: Array.isArray(q.options) ? (q.options as string[]).map(z) : [],
    marks: q.qtype === "heading" ? 0 : Number(q.marks),
    heading: q.qtype === "heading",
    indent: Boolean(q.parent_eq_id),
    note: q.is_drawing ? "Drawing / practical: teacher assessment required." : undefined,
    scheme: written ? z([keyText(q), q.model_answer, q.marking_points].filter(Boolean).join(" - ")) || undefined : undefined,
  }));
  const meta = e as unknown as { zec_subjects: { name: string }; zec_classes: { name: string } | null; zec_categories: { name: string } | null };
  return {
    title: z(e.title),
    subtitle: [meta.zec_subjects.name, meta.zec_classes?.name, meta.zec_categories?.name, `${e.duration_min} minutes`].filter(Boolean).join(" · "),
    instructions: z(e.instructions ?? ""),
    written,
    status: e.status,
    opensAt: e.opens_at as string,
    questions,
  };
}

/** Past BECE (or other past examination) questions, or approved ZEC questions, in one subject. */
export async function bankSet(opts: { subjectId: string; collection: "past" | "official"; year?: number | null; subjects: { id: string }[] }) {
  if (!opts.subjects.some((x) => x.id === opts.subjectId)) return null;
  const s = db();
  // Only questions not in an examination that is still to be written (the practice view guarantees that).
  let q = s
    .from("zec_practice_questions")
    .select("id, parent_id, label, qtype, prompt, options, marks, answer, marking_points, model_answer, is_drawing, exam_year, year_verified, source, paper_section, topic, submission_id")
    .eq("subject_id", opts.subjectId)
    .eq("collection", opts.collection)
    .order("exam_year", { ascending: false, nullsFirst: false })
    .order("sort")
    .limit(500);
  if (opts.year) q = q.eq("exam_year", opts.year);
  const [{ data }, schools, { data: subj }] = await Promise.all([q, knownSchools(), s.from("zec_subjects").select("name").eq("id", opts.subjectId).single()]);
  const rows = (data ?? []) as unknown as (ExamQ & { parent_id: string | null; exam_year: number | null; year_verified: boolean; source: string; paper_section: string; topic: string })[];
  const z = (t: string) => zecName(t, schools);
  const questions: PaperQ[] = rows.map((r) => ({
    label: r.label,
    prompt: z(r.prompt),
    options: Array.isArray(r.options) ? (r.options as string[]).map(z) : [],
    marks: Number(r.marks),
    indent: Boolean(r.parent_id),
    note: [
      opts.collection === "past" ? (r.exam_year ? `${r.source || "Past examination"} ${r.exam_year}${r.year_verified ? "" : " (year not yet checked)"}${r.paper_section ? `, ${r.paper_section}` : ""}` : "Past question (year unknown)") : "",
      r.topic ? `Topic: ${r.topic}` : "",
      r.is_drawing ? "Drawing / practical: teacher assessment required." : "",
    ]
      .filter(Boolean)
      .join(" · ") || undefined,
    scheme: z([keyText(r), r.model_answer, r.marking_points].filter(Boolean).join(" - ")) || undefined,
  }));
  return {
    title: `${subj?.name ?? "Subject"}: ${opts.collection === "past" ? "past examination questions" : "approved ZEC questions"}${opts.year ? ` (${opts.year})` : ""}`,
    subtitle: `${questions.length} question(s) · answers and marking schemes included`,
    questions,
  };
}

export const stampFor = (me: ZecTeacher) => `Downloaded by ${me.teacher_no ?? "ZEC teacher"} on ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC · ZIVA EXAMINATION CONSULT`;
