import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { currentLearner, db } from "@/server/zec/core";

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
    .select("title, class_id, results_status, qp:zec_papers!zec_exams_question_paper_id_fkey(storage_path), sp:zec_papers!zec_exams_scheme_paper_id_fkey(storage_path)")
    .eq("id", id)
    .maybeSingle();
  const { data: attempt } = await s.from("zec_attempts").select("status").eq("exam_id", id).eq("learner_id", me.id).maybeSingle();
  if (!exam || exam.results_status !== "released" || !attempt || attempt.status !== "submitted") return new Response("Not allowed", { status: 403 });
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
  const bytes = await doc.save();
  const name = `ZEC-${which === "questions" ? "question-paper" : "marking-scheme"}-${exam.title.replace(/[^A-Za-z0-9]+/g, "-").slice(0, 60)}.pdf`;
  return new Response(new Uint8Array(bytes), {
    headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${name}"`, "cache-control": "private, no-store" },
  });
}
