"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/server/zec/core";
import { allowedSubjects, requireTeacher, submissionEvent } from "@/server/zec/teacher";
import { applyFixes } from "@/server/zec/fixes";

const UUID = /^[0-9a-f-]{36}$/;

async function ownSubmission(id: string) {
  const me = await requireTeacher();
  if (!UUID.test(id) || me.status !== "approved") return null;
  const { data } = await db().from("zec_submissions").select("id, teacher_id, status").eq("id", id).maybeSingle();
  if (!data || data.teacher_id !== me.id || data.status === "withdrawn") return null;
  return data;
}

/** A one-time upload ticket for a missing picture. */
export async function fixImageTicket(submissionId: string, fileName: string): Promise<{ path: string; token: string } | { error: string }> {
  if (!(await ownSubmission(submissionId))) return { error: "Not allowed." };
  const raw = (fileName.split(".").pop() ?? "").toLowerCase();
  const ext = raw === "jpeg" ? "jpg" : raw;
  if (!["png", "jpg", "webp"].includes(ext)) return { error: `${fileName}: choose a picture (.jpg, .png or .webp).` };
  const path = `images/${new Date().toISOString().slice(0, 10)}-${randomBytes(8).toString("hex")}.${ext}`;
  const { data, error } = await db().storage.from("zec-files").createSignedUploadUrl(path);
  if (error || !data) return { error: "Upload could not start. Please try again." };
  return { path, token: data.token };
}

export type FixItem = { label: string; kind: "image" | "scheme"; imagePath?: string; text?: string };

/** Saves pictures and answers by question number, and places them on the questions. */
export async function saveFixes(submissionId: string, items: FixItem[]): Promise<{ ok?: string; error?: string }> {
  if (!(await ownSubmission(submissionId))) return { error: "Not allowed." };
  // "39 to 40 diagram", "39-40", "39, 40" or "39 & 40": the same picture or answer for each of those questions.
  const expand = (label: string): string[] => {
    const l = label.toLowerCase().replace(/\b(q(uestion)?s?|no|diagram|picture|figure|fig|for|and the)\b\.?/g, " ").trim();
    const range = l.match(/^(\d{1,3})\s*(?:to|-|–|through)\s*(\d{1,3})$/);
    if (range) {
      const [a, b] = [Number(range[1]), Number(range[2])];
      if (b >= a && b - a <= 30) return Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
    }
    const list = l.split(/\s*(?:,|&|\band\b|\s)\s*/).filter(Boolean);
    if (list.length > 1 && list.every((x) => /^\d{1,3}(?:\(?[a-z]{1,4}\)?)*$/.test(x))) return list;
    return [label];
  };
  const rows = items
    .slice(0, 200)
    .flatMap((it) => expand(String(it.label ?? "")).map((label) => ({ ...it, label })))
    .map((it) => ({
      submission_id: submissionId,
      label: String(it.label ?? "").trim().slice(0, 20),
      kind: it.kind === "image" ? "image" : "scheme",
      image_path: it.kind === "image" && /^images\/[0-9a-z.-]+\.(png|jpg|webp)$/.test(it.imagePath ?? "") ? it.imagePath : null,
      scheme_text: it.kind === "scheme" ? String(it.text ?? "").trim().slice(0, 6000) : null,
    }))
    .filter((r) => /\d/.test(r.label) && (r.kind === "image" ? r.image_path : r.scheme_text));
  if (!rows.length) return { error: "Give each picture or answer its question number (for example 5 or 7(a))." };
  const { error } = await db().from("zec_submission_fixes").insert(rows);
  if (error) return { error: "Could not save. Please try again." };
  const placed = await applyFixes(submissionId);
  const pics = rows.filter((r) => r.kind === "image").length;
  await submissionEvent(submissionId, "teacher", "sent missing pictures or answers", `${pics} picture(s), ${rows.length - pics} answer(s) for: ${rows.map((r) => r.label).join(", ")}`);
  revalidatePath(`/zec/teacher/submissions/${submissionId}`);
  const waiting = rows.length - placed;
  return {
    ok: `${rows.length} received. ${placed} placed on their questions now.${waiting > 0 ? ` ${waiting} will be placed when ZIVA reads your paper (or check the question number).` : ""}`,
  };
}

// ---------- Teachers post single questions straight to the bank (owner, 12 Dec 2026) ----------

/** A one-time upload ticket for a question's picture. */
export async function questionImageTicket(fileName: string): Promise<{ path: string; token: string } | { error: string }> {
  const me = await requireTeacher();
  if (me.status !== "approved") return { error: "Your account is not active." };
  const raw = (fileName.split(".").pop() ?? "").toLowerCase();
  const ext = raw === "jpeg" ? "jpg" : raw;
  if (!["png", "jpg", "webp"].includes(ext)) return { error: "Choose a picture (.jpg, .png or .webp)." };
  const path = `images/${new Date().toISOString().slice(0, 10)}-${randomBytes(8).toString("hex")}.${ext}`;
  const { data, error } = await db().storage.from("zec-files").createSignedUploadUrl(path);
  if (error || !data) return { error: "Upload could not start. Please try again." };
  return { path, token: data.token };
}

export type PostState = { ok?: string; error?: string } | undefined;

export async function postQuestion(_: PostState, f: FormData): Promise<PostState> {
  const me = await requireTeacher();
  if (me.status !== "approved") return { error: "Your account is not active." };
  const t = (k: string) => String(f.get(k) ?? "").trim();
  const subjectId = t("subject");
  const classId = t("class");
  const qtype = t("qtype");
  const prompt = t("prompt").slice(0, 6000);
  const marks = Number(t("marks") || "1");
  const scheme = t("scheme").slice(0, 6000);
  const image = t("image");
  if (!(await allowedSubjects(me.id)).some((x) => x.id === subjectId)) return { error: "Choose one of your subjects." };
  const s = db();
  const { data: cls } = await s.from("zec_classes").select("id").eq("id", UUID.test(classId) ? classId : "00000000-0000-0000-0000-000000000000").maybeSingle();
  if (!cls) return { error: "Choose the class." };
  if (!["mcq", "tf", "gap", "short", "essay"].includes(qtype)) return { error: "Choose the type of question." };
  if (prompt.length < 3) return { error: "Type the question." };
  if (!Number.isFinite(marks) || marks <= 0 || marks > 100) return { error: "Marks must be between 1 and 100." };

  let options: string[] = [];
  let answer: unknown = null;
  if (qtype === "mcq") {
    options = t("options")
      .split(/\n+/)
      .map((o) => o.trim().replace(/^\(?[A-Fa-f][.)]\s*/, ""))
      .filter(Boolean)
      .slice(0, 6);
    if (options.length < 2) return { error: "Give at least 2 options, one per line." };
    const letter = t("correct").toUpperCase();
    const idx = letter ? letter.charCodeAt(0) - 65 : -1;
    if (idx < 0 || idx >= options.length) return { error: "Choose the correct option (A, B, C …) from your options." };
    answer = { correct: idx };
  } else if (qtype === "tf") {
    options = ["True", "False"];
    if (!["true", "false"].includes(t("tf"))) return { error: "Choose whether the answer is True or False." };
    answer = { correct: t("tf") === "true" };
  } else if (qtype === "gap" || qtype === "short") {
    if (!scheme) return { error: "Give the answer in the marking scheme box (several accepted answers: separate with /)." };
    answer = { accepted: scheme.split(/\s*\/\s*|\s+or\s+|\n+/).map((x) => x.trim()).filter(Boolean).slice(0, 30) };
  } else if (!scheme) {
    return { error: "Give the marking points for this question." };
  }

  const { data: last } = await s.from("zec_questions").select("sort").eq("class_id", classId).eq("subject_id", subjectId).order("sort", { ascending: false }).limit(1).maybeSingle();
  const { error } = await s.from("zec_questions").insert({
    class_id: classId,
    subject_id: subjectId,
    topic: t("topic").slice(0, 200),
    strand: "",
    qtype,
    label: "",
    sort: (last?.sort ?? 0) + 1,
    prompt,
    options,
    answer,
    marks,
    is_drawing: false,
    image_path: /^images\/[0-9a-z.-]+\.(png|jpg|webp)$/.test(image) ? image : null,
    marking_points: scheme || null,
    collection: "official",
    review_status: "draft",
    source: `Teacher ${me.teacher_no ?? ""}`.trim().slice(0, 80),
    posted_by: me.id,
  });
  if (error) return { error: `Could not save: ${error.message}` };
  revalidatePath("/zec/teacher/questions");
  return { ok: "Question posted to the ZEC question bank. ZIVA will check it and use it in an examination." };
}

/** A teacher removes their own question while it is still waiting (not yet approved or used). */
export async function removeMyQuestion(f: FormData) {
  const me = await requireTeacher();
  const id = String(f.get("id") ?? "");
  if (!UUID.test(id)) return;
  const s = db();
  const { count } = await s.from("zec_exam_questions").select("id", { count: "exact", head: true }).eq("source_question_id", id);
  if (count) return;
  await s.from("zec_questions").update({ is_archived: true }).eq("id", id).eq("posted_by", me.id).eq("review_status", "draft");
  revalidatePath("/zec/teacher/questions");
}
