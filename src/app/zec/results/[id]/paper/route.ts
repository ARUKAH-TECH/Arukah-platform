import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { currentLearner, db } from "@/server/zec/core";
import { classAccess, noClass } from "@/server/zec/classView";
import { questionPaperPdf, type PaperQ } from "@/server/zec/paperPdf";

// Released question paper or marking scheme for a learner, as a PDF with the
// ZIVA EXAMINATION CONSULT logo and the learner's ZEC ID on every page.
// Only after the class results are released; only PDFs (Word files are not given out).

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentLearner();
  if (!me) return new Response("Please sign in.", { status: 401 });
  const { id } = await params;
  const which = new URL(request.url).searchParams.get("doc") === "questions" ? "questions" : "scheme";
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const s = db();
  const { data: exam } = await s
    .from("zec_exams")
    .select("title, class_id, results_status, duration_min, zec_subjects(name), zec_categories(name), qp:zec_papers!zec_exams_question_paper_id_fkey(storage_path), sp:zec_papers!zec_exams_scheme_paper_id_fkey(storage_path)")
    .eq("id", id)
    .maybeSingle();
  const { data: attempt } = await s.from("zec_attempts").select("status").eq("exam_id", id).eq("learner_id", me.id).maybeSingle();
  if (!exam || exam.results_status !== "released" || !attempt || attempt.status !== "submitted") return new Response("Not allowed", { status: 403 });
  const access = await classAccess(me.class_id);
  const title = access.showClass ? exam.title : noClass(exam.title);
  const fileName = `ZEC-${which === "questions" ? "question-paper" : "marking-scheme"}-${title.replace(/[^A-Za-z0-9]+/g, "-").slice(0, 60)}.pdf`;
  const send = (bytes: Uint8Array) =>
    new Response(new Uint8Array(bytes), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${fileName}"`, "cache-control": "private, no-store" } });

  // JHS 2 and candidates never see a class: they get a ZEC paper made from the typed questions
  // (the uploaded file may print the class on it). Every page carries ZEC branding and their ZEC ID.
  if (!access.showClass) {
    const { data: qs } = await s
      .from("zec_exam_questions")
      .select("label, qtype, prompt, options, answer, marks, parent_eq_id, is_drawing, marking_points, model_answer")
      .eq("exam_id", id)
      .order("sort");
    if (qs?.length) {
      const key = (q: { qtype: string; options: unknown; answer: unknown }) => {
        const a = q.answer as { correct?: number | boolean } | null;
        if (q.qtype === "mcq" && typeof a?.correct === "number") return `Answer: ${String.fromCharCode(65 + a.correct)}`;
        if (q.qtype === "tf" && typeof a?.correct === "boolean") return `Answer: ${a.correct ? "True" : "False"}`;
        return "";
      };
      const questions: PaperQ[] = qs.map((q) => ({
        label: q.label,
        prompt: noClass(q.prompt),
        options: Array.isArray(q.options) ? (q.options as string[]) : [],
        marks: q.qtype === "heading" ? 0 : Number(q.marks),
        heading: q.qtype === "heading",
        indent: Boolean(q.parent_eq_id),
        note: q.is_drawing ? "Drawing / practical: teacher assessment required." : undefined,
        scheme: which === "scheme" ? [key(q), q.model_answer, Array.isArray(q.marking_points) ? (q.marking_points as string[]).join("; ") : q.marking_points].filter(Boolean).join(" - ") || undefined : undefined,
      }));
      const subtitle = [
        (exam.zec_subjects as unknown as { name: string } | null)?.name,
        (exam.zec_categories as unknown as { name: string } | null)?.name,
        `${exam.duration_min} minutes`,
        which === "scheme" ? "Marking scheme" : "Question paper",
      ]
        .filter(Boolean)
        .join(" · ");
      const stamp = `${me.ziva_id} · ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Accra" })}`;
      return send(await questionPaperPdf({ title, subtitle, questions, stamp }));
    }
  }
  const path = ((which === "questions" ? exam.qp : exam.sp) as unknown as { storage_path: string } | null)?.storage_path;
  if (!path || !path.endsWith(".pdf")) return new Response("Not available", { status: 404 });
  const file = await s.storage.from("zec-files").download(path);
  if (file.error || !file.data) return new Response("Could not open the file.", { status: 502 });

  const doc = await PDFDocument.load(await file.data.arrayBuffer(), { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  let logo: Awaited<ReturnType<PDFDocument["embedJpg"]>> | null = null;
  try {
    logo = await doc.embedJpg(await readFile(join(process.cwd(), "public/branding/ziva/ziva-logo.jpg")));
  } catch {
    logo = null;
  }
  const line = `ZIVA EXAMINATION CONSULT (ZEC) · ${me.ziva_id}`;
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    if (logo) {
      const w = Math.min(width, height) * 0.55;
      const h = w * (logo.height / logo.width);
      page.drawImage(logo, { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h, opacity: 0.12 });
      page.drawImage(logo, { x: width - 52, y: height - 52, width: 40, height: 40 * (logo.height / logo.width), opacity: 0.6 });
    }
    const size = Math.max(14, width / 30);
    page.drawText(line, { x: width * 0.12, y: height * 0.2, size, font, color: rgb(0.04, 0.24, 0.57), opacity: 0.12, rotate: degrees(35) });
    page.drawText(`${line} · not for sharing`, { x: 24, y: 14, size: 8, font, color: rgb(0.3, 0.3, 0.3), opacity: 0.8 });
  }
  return send(await doc.save());
}
