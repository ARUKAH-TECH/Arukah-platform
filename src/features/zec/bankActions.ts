"use server";

import { applyFixes } from "@/server/zec/fixes";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { requireAdmin } from "@/server/auth";
import { db, logActivity } from "@/server/zec/core";

// Question bank, uploaded papers and question pictures. Admin only.

const UUID = /^[0-9a-f-]{36}$/;
const QTYPES = ["mcq", "tf", "gap", "short", "essay", "practical", "heading"] as const;
type QType = (typeof QTYPES)[number];
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const lines = (s: string) => s.split(/\n+/).map((x) => x.trim()).filter(Boolean);

export type BankState = { error?: string; ok?: string } | undefined;

function answerFor(qtype: QType, f: FormData): { options: string[]; answer: unknown } | string {
  if (qtype === "mcq") {
    const options = lines(text(f, "options")).map((o) => o.replace(/^[A-Fa-f][.)]\s*/, ""));
    if (options.length < 2 || options.length > 6) return "Give 2 to 6 options, one per line.";
    const letter = text(f, "correct").toUpperCase();
    const idx = letter ? letter.charCodeAt(0) - 65 : -1;
    if (letter && (idx < 0 || idx >= options.length)) return "The correct option letter does not match the options.";
    return { options, answer: letter ? { correct: idx } : null };
  }
  if (qtype === "tf") {
    const v = text(f, "correct").toLowerCase();
    return { options: ["True", "False"], answer: v === "true" ? { correct: true } : v === "false" ? { correct: false } : null };
  }
  if (qtype === "gap" || qtype === "short") {
    const accepted = lines(text(f, "accepted")).slice(0, 30);
    return { options: [], answer: accepted.length ? { accepted } : null };
  }
  return { options: [], answer: null };
}

export async function saveQuestion(_: BankState, f: FormData): Promise<BankState> {
  await requireAdmin();
  const id = text(f, "id");
  const qtype = text(f, "qtype") as QType;
  if (!QTYPES.includes(qtype)) return { error: "Choose the question type." };
  const classId = text(f, "class");
  const subjectId = text(f, "subject");
  if (!UUID.test(classId) || !UUID.test(subjectId)) return { error: "Choose the class and subject." };
  const prompt = text(f, "prompt");
  if (!prompt || prompt.length > 6000) return { error: "Write the question." };
  const marks = Number(text(f, "marks") || 0);
  if (!Number.isFinite(marks) || marks < 0 || marks > 100) return { error: "Marks must be between 0 and 100." };
  const parentId = text(f, "parent");
  const ans = answerFor(qtype, f);
  if (typeof ans === "string") return { error: ans };
  const row = {
    class_id: classId,
    subject_id: subjectId,
    strand: text(f, "strand").slice(0, 200),
    sub_strand: text(f, "sub_strand").slice(0, 200),
    topic: text(f, "topic").slice(0, 200),
    qtype,
    parent_id: UUID.test(parentId) && parentId !== id ? parentId : null,
    label: text(f, "label").slice(0, 20),
    sort: Number(text(f, "sort")) || 0,
    prompt,
    options: ans.options,
    answer: ans.answer,
    marks: qtype === "heading" ? 0 : marks,
    is_drawing: f.get("is_drawing") === "on",
    marking_points: text(f, "marking_points").slice(0, 6000),
    model_answer: text(f, "model_answer").slice(0, 6000),
    explanation: text(f, "explanation").slice(0, 6000),
    collection: ["past", "official", "ai"].includes(text(f, "collection")) ? text(f, "collection") : "official",
    difficulty: ["easy", "intermediate", "difficult"].includes(text(f, "difficulty")) ? text(f, "difficulty") : null,
    source: text(f, "source").slice(0, 80),
    paper_section: text(f, "paper_section").slice(0, 60),
    exam_year: /^(19|20)\d{2}$/.test(text(f, "exam_year")) ? Number(text(f, "exam_year")) : null,
    // A year is shown to learners only when the Director ticks that it was checked against the real paper.
    year_verified: f.get("year_verified") === "on" && /^(19|20)\d{2}$/.test(text(f, "exam_year")),
    review_status: ["draft", "approved", "withdrawn"].includes(text(f, "review_status")) ? text(f, "review_status") : "approved",
    updated_at: new Date().toISOString(),
  };
  const s = db();
  const { error } = UUID.test(id) ? await s.from("zec_questions").update(row).eq("id", id) : await s.from("zec_questions").insert(row);
  if (error) return { error: `Could not save: ${error.message}` };
  if (row.collection === "ai" && row.review_status === "approved") {
    // AI questions never enter the official bank automatically; the Director's save here is the approval.
    await logActivity(null, "admin", "AI-generated question approved by the Director", { question: id || "new" });
  }
  revalidatePath("/admin/zec/bank");
  return { ok: UUID.test(id) ? "Saved." : "Question added." };
}

export async function archiveQuestion(f: FormData) {
  await requireAdmin();
  const id = text(f, "id");
  if (!UUID.test(id)) return;
  await db().from("zec_questions").update({ is_archived: text(f, "undo") !== "1" }).eq("id", id);
  revalidatePath("/admin/zec/bank");
}

/** A one-time upload permission for a paper PDF or a question picture. */
export async function uploadTicket(kind: "paper" | "image", fileName: string): Promise<{ path: string; token: string } | { error: string }> {
  await requireAdmin();
  const ext = (fileName.split(".").pop() ?? "").toLowerCase();
  const okExt = kind === "paper" ? ["pdf", "docx", "doc"] : ["png", "jpg", "jpeg", "webp"];
  if (!okExt.includes(ext)) return { error: kind === "paper" ? "Choose a PDF or Word file." : "Choose a PNG, JPG or WEBP picture." };
  const path = `${kind === "paper" ? "papers" : "images"}/${new Date().toISOString().slice(0, 10)}-${randomBytes(8).toString("hex")}.${ext === "jpeg" ? "jpg" : ext}`;
  const { data, error } = await db().storage.from("zec-files").createSignedUploadUrl(path);
  if (error || !data) return { error: "Upload could not start. Please try again." };
  return { path, token: data.token };
}

export async function registerPaper(kind: "questions" | "scheme", title: string, path: string): Promise<{ id?: string; error?: string }> {
  await requireAdmin();
  if (!/^papers\/[0-9a-z.-]+\.(pdf|docx|doc)$/.test(path)) return { error: "Unknown file." };
  const t = title.trim().slice(0, 160) || "Untitled paper";
  const { data, error } = await db().from("zec_papers").insert({ kind, title: t.length < 2 ? "Paper" : t, storage_path: path }).select("id").single();
  if (error || !data) return { error: "Could not save the paper." };
  await logActivity(null, "admin", "paper uploaded", { kind, title: t });
  return { id: data.id };
}

export async function setQuestionImage(questionId: string, path: string | null) {
  await requireAdmin();
  if (!UUID.test(questionId)) return;
  if (path !== null && !/^images\/[0-9a-z.-]+\.(png|jpg|webp)$/.test(path)) return;
  await db().from("zec_questions").update({ image_path: path, updated_at: new Date().toISOString() }).eq("id", questionId);
  revalidatePath("/admin/zec/bank");
}

export type DraftQuestion = {
  key: string;
  parentKey: string | null;
  label: string;
  qtype: QType;
  prompt: string;
  options: string[];
  marks: number;
  is_drawing: boolean;
  include: boolean;
  imagePath?: string | null;
  /** Answer or marking points found with the question (never shown to learners while writing). */
  scheme?: string;
};

/** The marking text, plus the correct option / accepted answers when they can be read from it. */
function fromScheme(qtype: string, options: string[], body: string): { marking_points: string; answer?: unknown } {
  const text = body.trim().slice(0, 6000);
  const out: { marking_points: string; answer?: unknown } = { marking_points: text };
  if (!text) return out;
  const letter = text.match(/^\(?([A-F])\)?[.)]?(?:\s|$)/i)?.[1]?.toUpperCase();
  if (qtype === "mcq" && letter && letter.charCodeAt(0) - 65 < options.length) out.answer = { correct: letter.charCodeAt(0) - 65 };
  const tf = text.match(/^(true|false)\.?$/i)?.[1]?.toLowerCase();
  if (qtype === "tf" && tf) out.answer = { correct: tf === "true" };
  if (qtype === "gap" || qtype === "short") out.answer = { accepted: lines(text.replace(/\s*\/\s*|\s+or\s+/gi, "\n")).slice(0, 30) };
  return out;
}

/** Saves reviewed questions from an imported paper into the bank, keeping parts under their parents. */
export async function importQuestions(input: { classId: string; subjectId: string; paperId: string | null; strand: string; topic: string; items: DraftQuestion[]; submissionId?: string | null }): Promise<{ ok?: string; error?: string }> {
  await requireAdmin();
  let submissionId: string | null = null;
  if (input.submissionId && UUID.test(input.submissionId)) {
    const { data: sub } = await db().from("zec_submissions").select("id").eq("id", input.submissionId).maybeSingle();
    submissionId = sub?.id ?? null;
  }
  if (!UUID.test(input.classId) || !UUID.test(input.subjectId)) return { error: "Choose the class and subject." };
  const items = input.items.filter((i) => i.include && i.prompt.trim()).slice(0, 300);
  if (!items.length) return { error: "No questions selected." };
  const s = db();
  const idOf = new Map<string, string>();
  const { data: last } = await s.from("zec_questions").select("sort").eq("class_id", input.classId).eq("subject_id", input.subjectId).order("sort", { ascending: false }).limit(1).maybeSingle();
  let sort = (last?.sort ?? 0) + 1;
  for (const it of items) {
    const qtype: QType = QTYPES.includes(it.qtype) ? it.qtype : "short";
    const options = qtype === "mcq" ? it.options.map((o) => o.trim()).filter(Boolean).slice(0, 6) : qtype === "tf" ? ["True", "False"] : [];
    const { data, error } = await s
      .from("zec_questions")
      .insert({
        class_id: input.classId,
        subject_id: input.subjectId,
        strand: input.strand.slice(0, 200),
        topic: input.topic.slice(0, 200),
        qtype,
        parent_id: it.parentKey ? (idOf.get(it.parentKey) ?? null) : null,
        label: it.label.slice(0, 20),
        sort: sort++,
        prompt: it.prompt.trim().slice(0, 6000),
        options,
        marks: qtype === "heading" ? 0 : Math.max(0, Math.min(100, Number(it.marks) || 0)),
        is_drawing: Boolean(it.is_drawing),
        image_path: it.imagePath && /^images\/[0-9a-z.-]+\.(png|jpg|webp)$/.test(it.imagePath) ? it.imagePath : null,
        paper_id: input.paperId && UUID.test(input.paperId) ? input.paperId : null,
        submission_id: submissionId,
        // Questions from a teacher's paper stay out of learner practice until the paper is approved.
        review_status: submissionId ? "draft" : "approved",
        ...(it.scheme?.trim() ? fromScheme(qtype, options, it.scheme) : {}),
      })
      .select("id")
      .single();
    if (error || !data) return { error: `Stopped at ${it.label || "a question"}: ${error?.message ?? "not saved"}` };
    idOf.set(it.key, data.id);
  }
  await logActivity(null, "admin", "questions imported", { count: items.length });
  // Pictures and answers the teacher sent by question number are placed now.
  const fixed = submissionId ? await applyFixes(submissionId) : 0;
  // Flag questions that look like ones already in the bank, for a person to decide.
  const { data: flagged } = await s.rpc("zec_flag_similar", { p_questions: [...idOf.values()], p_min: 0.55 });
  revalidatePath("/admin/zec/bank");
  return { ok: `${items.length} questions saved to the bank.${fixed ? ` ${fixed} picture(s)/answer(s) from the teacher placed on their questions.` : ""}${flagged ? ` ${flagged} possible repeat(s) flagged for checking.` : ""}` };
}

/** Applies a reviewed marking scheme: text by question number, matched to bank questions of one paper. */
export async function applyScheme(input: { questionPaperId: string; schemePaperId: string | null; items: { label: string; text: string }[] }): Promise<{ ok?: string; error?: string }> {
  await requireAdmin();
  if (!UUID.test(input.questionPaperId)) return { error: "Choose the question paper these answers belong to." };
  const s = db();
  const { data: qs } = await s.from("zec_questions").select("id, label, qtype, options").eq("paper_id", input.questionPaperId);
  const byLabel = new Map((qs ?? []).map((q) => [q.label.replace(/\s+/g, "").toLowerCase(), q]));
  let matched = 0;
  const missing: string[] = [];
  for (const it of input.items.slice(0, 400)) {
    const q = byLabel.get(it.label.replace(/\s+/g, "").toLowerCase());
    const body = it.text.trim().slice(0, 6000);
    if (!q || !body) {
      if (body) missing.push(it.label);
      continue;
    }
    const patch: Record<string, unknown> = { marking_points: body, updated_at: new Date().toISOString() };
    const letter = body.match(/^\(?([A-F])\)?[.)]?\s*$/i)?.[1]?.toUpperCase();
    if (q.qtype === "mcq" && letter && letter.charCodeAt(0) - 65 < (q.options as string[]).length) patch.answer = { correct: letter.charCodeAt(0) - 65 };
    const tf = body.match(/^(true|false)\.?$/i)?.[1]?.toLowerCase();
    if (q.qtype === "tf" && tf) patch.answer = { correct: tf === "true" };
    if (q.qtype === "gap" || q.qtype === "short") patch.answer = { accepted: lines(body.replace(/\s*\/\s*|\s+or\s+/gi, "\n")).slice(0, 30) };
    await s.from("zec_questions").update(patch).eq("id", q.id);
    matched += 1;
  }
  await logActivity(null, "admin", "marking scheme applied", { matched, schemePaper: input.schemePaperId });
  revalidatePath("/admin/zec/bank");
  return { ok: `Marking scheme added to ${matched} questions.${missing.length ? ` Not matched: ${missing.slice(0, 15).join(", ")}${missing.length > 15 ? "…" : ""}.` : ""}` };
}

/** Short-lived link to view a private ZEC file (admin). */
export async function adminFileLink(path: string): Promise<string | null> {
  await requireAdmin();
  if (!/^(papers|images)\/[0-9a-z.-]+\.(pdf|docx|doc|png|jpg|webp)$/.test(path)) return null;
  const { data } = await db().storage.from("zec-files").createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}
