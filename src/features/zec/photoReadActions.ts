"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth";
import { db, logActivity } from "@/server/zec/core";
import { askGemini } from "@/server/ai";
import { labelKey } from "@/server/zec/fixes";
import { zecName } from "@/server/zec/paperPdf";

// Reads a photo of an examination page with the AI reader (Google Gemini; fal.ai as a backup) and returns
// the questions typed out, with where each question's picture is on the photo (owner, 12 Dec 2026).
// Nothing is saved here; the admin checks the result and saves it.

export type PhotoQuestion = { label: string; prompt: string; options: string[]; figure: [number, number, number, number] | null };

const SYSTEM = `You read photographs of printed Ghanaian JHS examination papers (BECE style) and type the questions exactly as printed.
Return JSON only: {"questions":[{"label":"39","prompt":"…","options":["…","…"],"figure":[ymin,xmin,ymax,xmax] or null}]}
Rules:
- One entry per question number on the photo, in order. label = the number as printed ("39", "5(a)", "5(a)(ii)").
- prompt = the question text exactly as printed (fix only obvious line breaks). Do not answer or explain.
- options = the choices A, B, C, D… in order, WITHOUT the letters. [] if the question has no choices.
- figure = the box around the diagram, drawing, map, table picture or photo that belongs to THIS question (not the text), as [ymin, xmin, ymax, xmax] on a 0–1000 scale of the whole photo. null if the question has no picture.
- If one picture is shared by several questions (e.g. "Use the diagram to answer questions 39 and 40"), give the same box to each of them.
- If a word cannot be read, write [?] for it. Never invent options that are not visible.
- Ignore page numbers, headers and instructions that are not part of a question. Never type the paper's header (school or institution name, crest, motto, address, district, term, class, teacher's name).
- If a question itself mentions the name of a school, college or institution, write "ZIVA EXAMINATION CONSULT" in its place. Leave out any teacher's or examiner's name.`;

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

export async function readQuestionPhoto(path: string): Promise<{ questions?: PhotoQuestion[]; error?: string }> {
  await requireAdmin();
  if (!/^images\/[0-9a-z.-]+\.(png|jpg|webp)$/.test(path)) return { error: "Unknown picture." };
  const s = db();
  let o: Record<string, unknown> | null = null;
  if (process.env.GEMINI_API_KEY?.trim()) {
    const file = await s.storage.from("zec-files").download(path);
    if (file.data) {
      const base64 = Buffer.from(await file.data.arrayBuffer()).toString("base64");
      o = await askGemini(SYSTEM, "Type out every question on this examination page and return the JSON.", 8000, [
        { mime: path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : "image/jpeg", base64 },
      ]);
    }
  }
  if (!o && process.env.FAL_KEY?.trim()) {
    const { data: signed } = await s.storage.from("zec-files").createSignedUrl(path, 600);
    if (signed?.signedUrl) {
      try {
        const res = await fetch("https://fal.run/openrouter/router/vision", {
          method: "POST",
          headers: { Authorization: `Key ${process.env.FAL_KEY.trim()}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: process.env.FAL_VISION_MODEL || "google/gemini-2.5-flash",
            system_prompt: SYSTEM,
            prompt: "Type out every question on this examination page and return the JSON.",
            image_urls: [signed.signedUrl],
            temperature: 0.1,
            max_tokens: 8000,
          }),
          signal: AbortSignal.timeout(90_000),
        });
        if (res.ok) {
          const out = String(((await res.json()) as { output?: string }).output ?? "");
          o = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
        }
      } catch {
        o = null;
      }
    }
  }
  if (!o) return { error: "The AI reader could not read this photo now. Try again in a minute, or with a clearer, straight photo." };
  const list = Array.isArray(o.questions) ? (o.questions as Record<string, unknown>[]) : [];
  const questions: PhotoQuestion[] = list
    .map((q) => {
      const f = Array.isArray(q.figure) && q.figure.length === 4 ? (q.figure as unknown[]).map(Number) : null;
      const ok = f && f.every((n) => Number.isFinite(n) && n >= 0 && n <= 1000) && f[2] > f[0] && f[3] > f[1];
      return {
        label: clean(q.label, 20),
        prompt: clean(q.prompt, 4000),
        options: (Array.isArray(q.options) ? q.options : []).map((x) => clean(x, 500).replace(/^\(?[A-Fa-f][.)]\s+/, "")).filter(Boolean).slice(0, 6),
        figure: ok ? (f as [number, number, number, number]) : null,
      };
    })
    .filter((q) => /\d/.test(q.label) && (q.prompt || q.figure));
  if (!questions.length) return { error: "No numbered questions were found on this photo." };
  return { questions };
}

export type PhotoSave = { label: string; prompt: string; options: string[]; imagePath: string | null; replaceText: boolean };

/** Saves read questions into a teacher's submission: pictures (and text where asked) go on the question with the
 *  same number; numbers not yet in the bank are added as new questions. */
export async function savePhotoQuestions(submissionId: string, items: PhotoSave[]): Promise<{ ok?: string; error?: string }> {
  await requireAdmin();
  if (!/^[0-9a-f-]{36}$/.test(submissionId)) return { error: "Unknown submission." };
  const s = db();
  const { data: sub } = await s.from("zec_submissions").select("id, class_id, subject_id, question_paper_id").eq("id", submissionId).maybeSingle();
  if (!sub) return { error: "Unknown submission." };
  const { data: qs } = await s.from("zec_questions").select("id, label, sort, options").eq("submission_id", submissionId).eq("is_archived", false);
  // School names that slip through the reader become ZIVA EXAMINATION CONSULT (every school ZEC knows of).
  const [{ data: ts }, { data: ls }] = await Promise.all([s.from("zec_teachers").select("school"), s.from("zec_learners").select("school")]);
  const schools = [...(ts ?? []), ...(ls ?? [])].map((r) => String(r.school ?? "")).filter((x) => x.length >= 6 && !/^ps$/i.test(x));
  const clean = (t: string) => zecName(t, schools);
  const byKey = new Map((qs ?? []).map((q) => [labelKey(q.label ?? ""), q]));
  let sort = Math.max(0, ...(qs ?? []).map((q) => Number(q.sort) || 0)) + 1;
  let pictures = 0;
  let texts = 0;
  let added = 0;
  for (const it of items.slice(0, 200)) {
    const label = String(it.label ?? "").trim().slice(0, 20);
    if (!/\d/.test(label)) continue;
    const img = it.imagePath && /^images\/[0-9a-z.-]+\.(png|jpg|webp)$/.test(it.imagePath) ? it.imagePath : null;
    const prompt = clean(String(it.prompt ?? "").trim().slice(0, 6000));
    const options = (it.options ?? []).map((o) => clean(String(o).trim())).filter(Boolean).slice(0, 6);
    const q = byKey.get(labelKey(label));
    if (q) {
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (img) {
        patch.image_path = img;
        pictures++;
      }
      if (it.replaceText && prompt) {
        patch.prompt = prompt;
        if (options.length >= 2) {
          patch.options = options;
          // A changed list of options needs its answer chosen again.
          if (JSON.stringify(options) !== JSON.stringify(q.options)) patch.answer = null;
        }
        texts++;
      }
      if (Object.keys(patch).length > 1) await s.from("zec_questions").update(patch).eq("id", q.id);
    } else if (prompt || img) {
      const { error } = await s.from("zec_questions").insert({
        class_id: sub.class_id,
        subject_id: sub.subject_id,
        strand: "",
        topic: "",
        qtype: options.length >= 2 ? "mcq" : "short",
        label,
        sort: sort++,
        prompt: prompt || `Question ${label} (see the picture)`,
        options,
        marks: 1,
        is_drawing: false,
        image_path: img,
        paper_id: sub.question_paper_id,
        submission_id: sub.id,
        review_status: "draft",
      });
      if (!error) added++;
    }
  }
  await logActivity(null, "admin", "questions read from photos", { submission: submissionId, pictures, texts, added });
  revalidatePath(`/admin/zec/submissions/${submissionId}`);
  return {
    ok: `${pictures} picture(s) attached, ${texts} question text(s) replaced, ${added} new question(s) added.${added ? " Give the new choice questions their correct answers before approving." : ""}`,
  };
}
